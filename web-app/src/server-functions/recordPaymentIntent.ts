import { assertEventAccess } from './organizerBlockPolicy'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'
import { db } from '../../drizzle/db'
import { participantT } from '../../drizzle/schema'
import { auth } from '~/lib/auth'
import { and, eq } from 'drizzle-orm'

const RecordPaymentIntentSchema = z.object({
  eventId: z.string().min(1, 'Event ID is required')
})

export const recordPaymentIntent = createServerFn({ method: 'POST' })
  .validator((payload: unknown) => {
    const parsed = RecordPaymentIntentSchema.safeParse(payload)
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
        .join('; ')
      throw new Error(`Invalid payment intent payload: ${issues}`)
    }
    return parsed.data
  })
  .handler(async ({ data }) => {
    const request = getRequest()
    const session = await auth.api.getSession({ headers: request.headers })

    if (!session?.user?.id) {
      throw new Error('You must be signed in to record payment intent')
    }

    return db.transaction(async (tx) => {
      const event = await assertEventAccess(tx, data.eventId, session.user.id)
      if (event.paymentMode === 'free') throw new Error('This event is free.')

      const participant = await tx.query.participantT.findFirst({
        where: and(
          eq(participantT.eventId, data.eventId),
          eq(participantT.userId, session.user.id)
        )
      })

      if (!participant) {
        throw new Error('You must join this event to record payment intent')
      }

      if (!participant.paymentIntentRecordedAt) {
        await tx
          .update(participantT)
          .set({ paymentIntentRecordedAt: new Date() })
          .where(eq(participantT.id, participant.id))
      }

      return { success: true }
    })
  })
