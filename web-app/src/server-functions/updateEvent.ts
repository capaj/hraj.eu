import { eventsVisibleToUser } from './organizerBlockPolicy'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'
import {
  coreGroupT,
  eventPaymentModes,
  eventT,
  participantT,
  user,
  venueT
} from '../../drizzle/schema'
import { db } from 'drizzle/db'
import { auth } from '~/lib/auth'
import { eq, and, asc, inArray } from 'drizzle-orm'
import { assertNoVenueEventConflict } from './eventVenueConflicts'
import { env } from 'cloudflare:workers'
import { Resend } from 'resend'
import { sendVenueChangeEmail } from '~/lib/email/sendVenueChangeEmail'
import {
  sendEventTimeChangeEmail,
  type EventTiming
} from '~/lib/email/sendEventTimeChangeEmail'
import type { EmailLocale } from '~/lib/email/sendCancellationEmail'
import {
  prepareEventPaymentUpdate,
  promotePaymentWaitlist
} from '../lib/fio/payments'
import { getWaitlistParticipantIdsToPromote } from './waitlistPromotion'

const LOCATION_FALLBACK = 'Location TBD'
const resend = new Resend(env.RESEND_API_KEY)

const UpdateEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  sport: z.string().min(1).optional(),
  venueId: z.string().min(1).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  startTime: z.string().min(1).optional(),
  duration: z.number().int().positive().optional(),
  minParticipants: z.number().int().positive().optional(),
  idealParticipants: z.number().int().positive().optional(),
  maxParticipants: z.number().int().positive().optional(),
  reservedParticipants: z.number().int().min(0).optional(),
  cancellationHours: z.number().int().min(0).max(72).optional(),
  cancellationMinutes: z.number().int().min(0).max(59).optional(),
  price: z.union([z.number(), z.string()]).optional(),
  currency: z.string().optional(),
  paymentDetails: z.string().optional(),
  paymentMode: z.enum(eventPaymentModes).optional(),
  requirePayment: z.boolean().optional(),
  gameRules: z.string().optional(),
  isPublic: z.boolean().optional(),
  allowedSkillLevels: z
    .array(z.enum(['beginner', 'intermediate', 'advanced']))
    .optional(),
  requireSkillLevel: z.boolean().optional(),
  qrCodeImages: z.array(z.string()).optional(),
  coreGroupId: z.string().min(1).optional(),
  coreGroupExclusiveHours: z
    .number()
    .int()
    .min(2)
    .max(24 * 14)
    .optional(),
  clearCoreGroup: z.boolean().optional()
})

export type UpdateEventData = z.infer<typeof UpdateEventSchema>

export const updateEvent = createServerFn({ method: 'POST' })
  .validator((payload: unknown) => {
    const parsed = UpdateEventSchema.safeParse(payload)
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')
      throw new Error(`Invalid event data: ${issues}`)
    }
    return parsed.data
  })
  .handler(async ({ data }) => {
    const request = getRequest()
    const session = await auth.api.getSession({ headers: request.headers })

    if (!session?.user?.id) {
      throw new Error('You must be logged in to update an event')
    }

    const event = await db.query.eventT.findFirst({
      where: eq(eventT.id, data.id)
    })

    if (!event) {
      throw new Error('Event not found')
    }

    if (event.organizerId !== session.user.id) {
      throw new Error('You can only update events you organized')
    }

    const venueChanged =
      data.venueId !== undefined && data.venueId !== event.venueId
    const timingChanged =
      (data.date !== undefined && data.date !== event.date) ||
      (data.startTime !== undefined && data.startTime !== event.startTime) ||
      (data.duration !== undefined && data.duration !== event.duration)
    const capacityIncreased =
      data.maxParticipants !== undefined &&
      data.maxParticipants > event.maxParticipants

    const previousVenue =
      venueChanged && event.venueId
        ? await db.query.venueT.findFirst({
            where: eq(venueT.id, event.venueId)
          })
        : null

    const organizerId = session.user.id
    const updates: Partial<typeof eventT.$inferInsert> = {}

    if (data.clearCoreGroup) {
      updates.coreGroupId = null
      updates.coreGroupExclusiveUntil = null
    } else if (data.coreGroupId) {
      const group = await db.query.coreGroupT.findFirst({
        where: and(
          eq(coreGroupT.id, data.coreGroupId),
          eq(coreGroupT.createdBy, organizerId)
        )
      })

      if (!group) {
        throw new Error('Selected core group does not exist')
      }

      updates.coreGroupId = group.id
      if (data.coreGroupExclusiveHours !== undefined) {
        const now = new Date()
        updates.coreGroupExclusiveUntil = new Date(
          now.getTime() + data.coreGroupExclusiveHours * 60 * 60 * 1000
        )
      }
    }

    if (data.title) updates.title = data.title
    if (data.sport) updates.sport = data.sport
    if (data.venueId) updates.venueId = data.venueId
    if (data.date) updates.date = data.date
    if (data.startTime) updates.startTime = data.startTime
    if (data.duration) updates.duration = data.duration
    if (data.minParticipants) updates.minParticipants = data.minParticipants
    if (data.idealParticipants !== undefined)
      updates.idealParticipants = data.idealParticipants
    if (data.maxParticipants) updates.maxParticipants = data.maxParticipants
    if (data.reservedParticipants !== undefined) {
      const maxParticipants = data.maxParticipants ?? event.maxParticipants
      updates.reservedParticipants = Math.max(
        0,
        Math.min(data.reservedParticipants, Math.max(maxParticipants - 1, 0))
      )
    }

    if (
      data.cancellationHours !== undefined &&
      data.cancellationMinutes !== undefined
    ) {
      updates.cancellationDeadlineMinutes =
        data.cancellationHours * 60 + data.cancellationMinutes
    }

    if (data.price !== undefined) {
      if (typeof data.price === 'string' && data.price !== '') {
        updates.price = Number(data.price)
      } else if (typeof data.price === 'number') {
        updates.price = data.price
      } else {
        updates.price = null
      }
    }

    if (data.currency) updates.currency = data.currency

    if (data.paymentDetails !== undefined)
      updates.paymentDetails = data.paymentDetails
    if (data.gameRules !== undefined) updates.gameRules = data.gameRules
    if (data.isPublic !== undefined) updates.isPublic = data.isPublic
    if (data.qrCodeImages !== undefined) {
      updates.qrCodeImages = data.qrCodeImages
    }

    if (data.requireSkillLevel !== undefined) {
      if (data.requireSkillLevel) {
        updates.requiredSkillLevel =
          data.allowedSkillLevels && data.allowedSkillLevels.length === 1
            ? data.allowedSkillLevels[0]
            : null
      } else {
        updates.requiredSkillLevel = null
      }
    }

    await assertNoVenueEventConflict(db, {
      viewerId: session.user.id,
      venueId: data.venueId ?? event.venueId,
      date: data.date ?? event.date,
      startTime: data.startTime ?? event.startTime,
      duration: data.duration ?? event.duration,
      excludeEventId: event.id
    })

    let waitlistParticipantsPromoted = 0
    await db.transaction(async (tx) => {
      const [currentEvent] = await tx
        .select()
        .from(eventT)
        .where(eq(eventT.id, data.id))
      if (!currentEvent) throw new Error('Event not found')
      if (data.paymentMode !== undefined) updates.paymentMode = data.paymentMode
      if (data.requirePayment !== undefined)
        updates.requirePayment = data.requirePayment
      Object.assign(
        updates,
        await prepareEventPaymentUpdate(tx, currentEvent, updates)
      )
      const usesFixedPayments =
        currentEvent.paymentMode === 'fio' ||
        currentEvent.requirePayment ||
        updates.paymentMode === 'fio' ||
        updates.requirePayment
      await tx.update(eventT).set(updates).where(eq(eventT.id, data.id))
      if (usesFixedPayments) {
        const occupied = await tx
          .select({
            status: participantT.status,
            guests: participantT.plusAttendees
          })
          .from(participantT)
          .where(eq(participantT.eventId, event.id))
        const occupiedCount = occupied
          .filter((p) => ['confirmed', 'pending_payment'].includes(p.status))
          .reduce((sum, p) => sum + 1 + p.guests.length, 0)
        if (
          occupiedCount +
            (updates.reservedParticipants ??
              currentEvent.reservedParticipants) >
          (updates.maxParticipants ?? currentEvent.maxParticipants)
        )
          throw new Error('Capacity cannot be lower than existing bookings')
        waitlistParticipantsPromoted = await promotePaymentWaitlist(tx, {
          ...currentEvent,
          ...updates
        } as typeof currentEvent)
        return
      }

      if (!capacityIncreased || data.maxParticipants === undefined) {
        return
      }

      const participants = await tx
        .select({
          id: participantT.id,
          status: participantT.status,
          plusAttendees: participantT.plusAttendees
        })
        .from(participantT)
        .where(eq(participantT.eventId, event.id))
        .orderBy(asc(participantT.createdAt))

      const participantIdsToPromote = getWaitlistParticipantIdsToPromote(
        participants,
        data.maxParticipants,
        updates.reservedParticipants ?? event.reservedParticipants
      )

      if (participantIdsToPromote.length) {
        await tx
          .update(participantT)
          .set({ status: 'confirmed' })
          .where(inArray(participantT.id, participantIdsToPromote))
      }
      waitlistParticipantsPromoted = participantIdsToPromote.length
    })

    const updatedEvent = {
      id: event.id,
      title: updates.title ?? event.title,
      description: updates.description ?? event.description,
      date: updates.date ?? event.date,
      startTime: updates.startTime ?? event.startTime,
      duration: updates.duration ?? event.duration
    }
    const [venueChangeEmailsSent, timeChangeEmailsSent] = await Promise.all([
      venueChanged && data.venueId
        ? notifyAttendeesAboutVenueChange({
            event: updatedEvent,
            previousVenue: formatLocation(
              previousVenue?.name,
              previousVenue?.address
            ),
            newVenueId: data.venueId,
            request
          })
        : Promise.resolve(0),
      timingChanged
        ? notifyAttendeesAboutTimeChange({
            event: updatedEvent,
            previousTiming: {
              date: event.date,
              startTime: event.startTime,
              duration: event.duration
            },
            request
          })
        : Promise.resolve(0)
    ])

    return {
      success: true,
      venueChangeEmailsSent,
      timeChangeEmailsSent,
      waitlistParticipantsPromoted
    }
  })

async function notifyAttendeesAboutVenueChange({
  event,
  previousVenue,
  newVenueId,
  request
}: {
  event: {
    id: string
    title: string
    description: string | null
    date: string
    startTime: string
    duration: number
  }
  previousVenue: string
  newVenueId: string
  request: Request
}): Promise<number> {
  const newVenue = await db.query.venueT.findFirst({
    where: eq(venueT.id, newVenueId)
  })
  const participants = await db
    .select({ email: user.email, name: user.name })
    .from(participantT)
    .innerJoin(user, eq(user.id, participantT.userId))
    .innerJoin(eventT, eq(eventT.id, participantT.eventId))
    .where(
      and(
        eq(participantT.eventId, event.id),
        inArray(participantT.status, [
          'confirmed',
          'pending_payment',
          'waitlisted',
          'invited'
        ]),
        eq(user.emailNotificationsDisabled, false),
        eventsVisibleToUser(user.id)
      )
    )

  const newVenueLocation = formatLocation(newVenue?.name, newVenue?.address)
  const eventUrl = new URL(`/events/${event.id}`, request.url).toString()
  const locale = getEmailLocale(request.headers.get('accept-language'))

  const sendResults = await Promise.all(
    participants
      .filter(
        (participant): participant is typeof participant & { email: string } =>
          Boolean(participant.email)
      )
      .map(async (participant) => {
        try {
          await sendVenueChangeEmail({
            resend,
            from: env.SENDER_EMAIL,
            to: participant.email,
            name: participant.name,
            event,
            previousVenue,
            newVenue: newVenueLocation,
            eventUrl,
            locale
          })
          return true
        } catch (error) {
          console.error(
            `Failed to send venue change email for event ${event.id} to ${participant.email}`,
            error
          )
          return false
        }
      })
  )

  return sendResults.filter(Boolean).length
}

async function notifyAttendeesAboutTimeChange({
  event,
  previousTiming,
  request
}: {
  event: {
    id: string
    title: string
    description: string | null
    date: string
    startTime: string
    duration: number
  }
  previousTiming: EventTiming
  request: Request
}): Promise<number> {
  const participants = await db
    .select({ email: user.email, name: user.name })
    .from(participantT)
    .innerJoin(user, eq(user.id, participantT.userId))
    .innerJoin(eventT, eq(eventT.id, participantT.eventId))
    .where(
      and(
        eq(participantT.eventId, event.id),
        inArray(participantT.status, [
          'confirmed',
          'pending_payment',
          'waitlisted',
          'invited'
        ]),
        eq(user.emailNotificationsDisabled, false),
        eventsVisibleToUser(user.id)
      )
    )

  const eventUrl = new URL(`/events/${event.id}`, request.url).toString()
  const locale = getEmailLocale(request.headers.get('accept-language'))
  const sendResults = await Promise.all(
    participants
      .filter(
        (participant): participant is typeof participant & { email: string } =>
          Boolean(participant.email)
      )
      .map(async (participant) => {
        try {
          await sendEventTimeChangeEmail({
            resend,
            from: env.SENDER_EMAIL,
            to: participant.email,
            name: participant.name,
            event,
            previousTiming,
            eventUrl,
            locale
          })
          return true
        } catch (error) {
          console.error(
            `Failed to send time change email for event ${event.id} to ${participant.email}`,
            error
          )
          return false
        }
      })
  )

  return sendResults.filter(Boolean).length
}

function formatLocation(
  name: string | null | undefined,
  address: string | null | undefined
): string {
  const parts = [name?.trim(), address?.trim()].filter((part): part is string =>
    Boolean(part)
  )
  return parts.length ? parts.join(', ') : LOCATION_FALLBACK
}

function getEmailLocale(acceptLanguage: string | null): EmailLocale {
  if (!acceptLanguage) {
    return 'cs'
  }

  return acceptLanguage
    .split(',')
    .map((language) => language.trim().toLowerCase())
    .some((language) => language.startsWith('en'))
    ? 'en'
    : 'cs'
}
