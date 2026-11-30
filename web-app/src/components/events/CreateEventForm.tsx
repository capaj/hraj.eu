import { useQuery } from '@tanstack/react-query'
import { getFioConnection } from '~/server-functions/fio'
import { useAuthSession } from '~/lib/auth-client'
import { fioConnectionQueryKey } from '~/lib/fio/queryKeys'
import { EventPaymentSettings, getEventPaymentModeLabel } from './EventPaymentSettings'
import { getLocalizedErrorMessage } from '~/lib/errorMessages'
import { useLingui } from '@lingui/react'
import { getSkillLevelName, getSportName } from '~/lib/localizedNames'
import React, { useState, useEffect, useId } from 'react'
import { Trans } from '@lingui/react/macro'
import { t, msg, plural } from '@lingui/core/macro'
import { i18n } from '~/lib/i18n'
import { Card, CardHeader, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Toggle } from '../ui/Toggle'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '../ui/dropdown-menu'
import { VenueSelector } from '../venues/VenueSelector'
import { AddVenueModal } from '../venues/AddVenueModal'
import { SportIcon } from '../sports/SportIcon'
import { ParticipantCapacityFields } from './ParticipantCapacityFields'
import { SPORTS, SKILL_LEVELS } from '../../lib/constants'
import {
  MIN_EVENT_PLAYERS,
  normalizeEventParticipantLimits,
  type EventParticipantLimits
} from '../../utils/eventParticipantLimits'
import { getVenues } from '~/server-functions/getVenues'
import { getCoreGroups } from '~/server-functions/getCoreGroups'
import { uploadEventQrImages } from '~/server-functions/uploadEventQrImages'
import { Venue, type SkillLevel } from '../../types'
import { eventT } from '../../../drizzle/schema'
import { AlertTriangle, ChevronDown, X } from 'lucide-react'

const MAX_QR_IMAGES = 10
const DURATION_PRESETS = [60, 90, 120]
const FIELD_LABEL = 'mb-1.5 block text-sm font-medium text-gray-700'
const FORM_INPUT = 'min-w-0 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-primary-500'

function EventFormSection({
  title,
  preview,
  children
}: {
  title: React.ReactNode
  preview?: string
  children: React.ReactNode
}) {
  return (
    <details
      className="group/section rounded-lg border border-gray-200 bg-white open:border-primary-200"
      onInvalid={(event) => {
        // Open before the browser focuses the invalid control.
        event.currentTarget.open = true
      }}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-gray-900">{title}</span>
          {preview && <span className="mt-0.5 block text-sm text-gray-600">{preview}</span>}
        </span>
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-gray-500 group-open/section:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-gray-100 px-3 py-4 sm:px-4">
        {children}
      </div>
    </details>
  )
}
// Merges existing and incoming URLs, preserving existing order and ignoring incoming duplicates.
function mergeQrCodeImageUrls(existing: string[], incoming: string[], limit: number): string[] {
  const next = [...existing, ...incoming]
  const unique: string[] = []
  const seen = new Set<string>()

  for (const url of next) {
    if (seen.has(url)) continue
    seen.add(url)
    unique.push(url)
  }

  return unique.slice(0, limit)
}

export type CreateEventFormData = Omit<
  typeof eventT.$inferInsert,
  | 'cancellationDeadlineMinutes'
  | 'organizerId'
  | 'requiredSkillLevel'
  | 'status'
  | 'cancellationReason'
  | 'createdAt'
  | 'updatedAt'
  | 'id'
  | 'price'
  | 'description'
  | 'paymentDetails'
  | 'gameRules'
  | 'venueId'
  | 'idealParticipants'
> & {
  cancellationHours: number
  cancellationMinutes: number
  allowedSkillLevels: SkillLevel[]
  requireSkillLevel: boolean
  price?: number | ''
  currency: string
  description?: string
  paymentDetails?: string
  gameRules?: string
  venueId: string
  idealParticipants: number
  qrCodeImages: string[]
  enableCoreGroup: boolean
  coreGroupId: string
  coreGroupExclusiveHours: number
}

type EventFormDraft = Omit<
  CreateEventFormData,
  'reservedParticipants' | 'coreGroupExclusiveHours'
> & {
  maxParticipantsInput: string
  reservedParticipants: string
  coreGroupExclusiveHours: string
}

function getCoreGroupExclusiveHours(until: Date) {
  const hours = Math.round(
    (new Date(until).getTime() - Date.now()) / (60 * 60 * 1000)
  )
  return Math.min(24 * 14, Math.max(2, hours))
}

interface CreateEventFormProps {
  onSubmit: (eventData: CreateEventFormData) => Promise<void> | void
  onCancel: () => void
  initialData?: Partial<CreateEventFormData>
  onCancelEvent?: (reason?: string) => Promise<void> | void
  isEdit?: boolean
  paymentSettingsLocked?: boolean
  loadOptions?: () => Promise<EventFormOptions>
}

type EventFormOptions = {
  venues: Venue[]
  coreGroups: Array<{ id: string; name: string; userIds: string[] }>
}

async function loadEventFormOptions(): Promise<EventFormOptions> {
  const [venues, coreGroups] = await Promise.all([getVenues(), getCoreGroups()])
  return { venues, coreGroups }
}

export const CreateEventForm: React.FC<CreateEventFormProps> = ({
  onSubmit,
  onCancel,
  initialData,
  onCancelEvent,
  paymentSettingsLocked = false,
  loadOptions = loadEventFormOptions,
  isEdit = !!initialData
}) => {
  useLingui()
  const formId = useId()
  const session = useAuthSession()
  const userId = session.data?.user?.id
  const fio = useQuery({
    queryKey: fioConnectionQueryKey(userId),
    queryFn: () => getFioConnection(),
    enabled: !!userId
  })

  // Calculate default date (one week from now) and format it for input
  const getDefaultDate = () => {
    const date = new Date()
    date.setDate(date.getDate() + 7) // Add 7 days
    return date.toISOString().split('T')[0] // Format as YYYY-MM-DD
  }

  const initialParticipantLimits = normalizeEventParticipantLimits({
    minParticipants: initialData?.minParticipants ?? 2,
    idealParticipants: initialData?.idealParticipants ?? 8,
    maxParticipants: initialData?.maxParticipants ?? 10
  })

  const [formData, setFormData] = useState<EventFormDraft>({
    title: initialData?.title || '',
    sport: initialData?.sport || '',
    venueId: initialData?.venueId || '',
    date: initialData?.date || getDefaultDate(),
    startTime: initialData?.startTime || '18:00',
    duration: initialData?.duration || 90,
    ...initialParticipantLimits,
    maxParticipantsInput: String(initialParticipantLimits.maxParticipants),
    reservedParticipants: String(initialData?.reservedParticipants ?? 0),
    cancellationHours: initialData?.cancellationHours ?? 2,
    cancellationMinutes: initialData?.cancellationMinutes ?? 0,
    price: initialData?.price || '',
    currency: initialData?.currency || 'CZK',
    paymentDetails: initialData?.paymentDetails || '',
    paymentMode: initialData?.paymentMode ?? 'manual',
    requirePayment: initialData?.requirePayment ?? false,
    gameRules: initialData?.gameRules || '',
    isPublic: initialData?.isPublic ?? true,
    allowedSkillLevels: initialData?.allowedSkillLevels || ['beginner', 'intermediate', 'advanced'],
    requireSkillLevel: initialData?.requireSkillLevel || false,
    qrCodeImages: initialData?.qrCodeImages || [],
    enableCoreGroup: Boolean(initialData?.coreGroupId),
    coreGroupId: initialData?.coreGroupId || '',
    coreGroupExclusiveHours: initialData?.coreGroupExclusiveUntil
      ? String(getCoreGroupExclusiveHours(initialData.coreGroupExclusiveUntil))
      : '48'
  })

  const calculatedPaymentAmountCents = formData.price
    ? Math.round(Number(formData.price) * 100 / (formData.idealParticipants || formData.maxParticipants))
    : undefined
  const paymentAmountCents = paymentSettingsLocked
    ? initialData?.pricePerPersonCents ?? undefined
    : calculatedPaymentAmountCents

  const [showAddVenueModal, setShowAddVenueModal] = useState(false)
  const [showCustomDuration, setShowCustomDuration] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [cancellationReason, setCancellationReason] = useState('')
  const [isCancellingEvent, setIsCancellingEvent] = useState(false)
  const [venues, setVenues] = useState<Venue[]>([])
  const [coreGroups, setCoreGroups] = useState<Array<{ id: string; name: string; userIds: string[] }>>([])
  const [isLoadingVenues, setIsLoadingVenues] = useState(true)
  const [isUploadingQrCodes, setIsUploadingQrCodes] = useState(false)

  // Fetch venues from database
  useEffect(() => {
    if (initialData) {
      setFormData((prev) => {
        const participantLimits = normalizeEventParticipantLimits({
          minParticipants:
            initialData.minParticipants ?? prev.minParticipants,
          idealParticipants:
            initialData.idealParticipants ?? prev.idealParticipants,
          maxParticipants:
            initialData.maxParticipants ?? prev.maxParticipants
        })

        return {
          ...prev,
          ...participantLimits,
          maxParticipantsInput:
            initialData.maxParticipants == null
              ? prev.maxParticipantsInput
              : String(participantLimits.maxParticipants),
          title: initialData.title || prev.title,
          sport: initialData.sport || prev.sport,
          venueId: initialData.venueId || prev.venueId,
          date: initialData.date || prev.date,
          startTime: initialData.startTime || prev.startTime,
          duration: initialData.duration || prev.duration,
          reservedParticipants:
            initialData.reservedParticipants == null
              ? prev.reservedParticipants
              : String(initialData.reservedParticipants),
          cancellationHours: initialData.cancellationHours ?? prev.cancellationHours,
          cancellationMinutes: initialData.cancellationMinutes ?? prev.cancellationMinutes,
          price: initialData.price ?? prev.price,
          currency: initialData.currency || prev.currency,
          paymentDetails: initialData.paymentDetails || prev.paymentDetails,
          paymentMode: initialData.paymentMode ?? prev.paymentMode,
          requirePayment: initialData.requirePayment ?? prev.requirePayment,
          gameRules: initialData.gameRules || prev.gameRules,
          isPublic: initialData.isPublic ?? prev.isPublic,
          allowedSkillLevels: initialData.allowedSkillLevels || prev.allowedSkillLevels,
          requireSkillLevel: initialData.requireSkillLevel ?? prev.requireSkillLevel,
          qrCodeImages: initialData.qrCodeImages || prev.qrCodeImages,
          enableCoreGroup: initialData.coreGroupId ? true : prev.enableCoreGroup,
          coreGroupId: initialData.coreGroupId || prev.coreGroupId,
          coreGroupExclusiveHours: initialData.coreGroupExclusiveUntil
            ? String(getCoreGroupExclusiveHours(initialData.coreGroupExclusiveUntil))
            : prev.coreGroupExclusiveHours
        }
      })
    }
  }, [initialData])


  useEffect(() => {
    const fetchVenues = async () => {
      try {
        setIsLoadingVenues(true)
        const options = await loadOptions()
        setVenues(options.venues)
        setCoreGroups(options.coreGroups)
      } catch (error) {
        console.error('Failed to load venues:', error)
      } finally {
        setIsLoadingVenues(false)
      }
    }
    fetchVenues()
  }, [loadOptions])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.sport) {
      alert(i18n._(msg`Please select a sport for your event.`))
      return
    }

    // Validate venue selection
    if (!formData.venueId) {
      alert(i18n._(msg`Please select a venue for your event.`))
      return
    }

    const coreGroupExclusiveHours = Number(formData.coreGroupExclusiveHours || '2')
    if (formData.enableCoreGroup) {
      if (!formData.coreGroupId) {
        alert(i18n._(msg`Please select a core group.`))
        return
      }
      if (coreGroupExclusiveHours < 2 || coreGroupExclusiveHours > 24 * 14) {
        alert(i18n._(msg`Core group window must be between 2 hours and 14 days.`))
        return
      }
    }

    // Enter can submit from the maximum players field before it loses focus.
    const { maxParticipantsInput, ...data } = formData
    const participantLimits = normalizeEventParticipantLimits({
      ...data,
      maxParticipants: Number(maxParticipantsInput)
    })
    if (participantLimits.maxParticipants !== data.maxParticipants) {
      handleParticipantLimitsChange(participantLimits)
    }
    onSubmit({
      ...data,
      ...participantLimits,
      reservedParticipants: Math.min(
        Number(data.reservedParticipants),
        participantLimits.maxParticipants - 1
      ),
      coreGroupExclusiveHours
    })
  }

  // `qrCodeImages` is managed via this helper only; `handleChange` intentionally excludes it.
  const updateQrCodeImages = (update: (prev: string[]) => string[]) => {
    setFormData((prev) => ({
      ...prev,
      qrCodeImages: update(prev.qrCodeImages)
    }))
  }

  const handleQrCodeUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = event.target.files
    if (!files) return

    const currentUniqueCount = mergeQrCodeImageUrls([], formData.qrCodeImages, MAX_QR_IMAGES).length
    const remainingSlots = MAX_QR_IMAGES - currentUniqueCount
    if (remainingSlots <= 0) {
      alert(t`You can upload a maximum of ${MAX_QR_IMAGES} QR code images.`)
      event.target.value = ''
      return
    }

    const selectedFiles = Array.from(files)
    const filesToUpload = selectedFiles.slice(0, remainingSlots)

    if (filesToUpload.length < selectedFiles.length) {
      alert(t`Only ${remainingSlots} more QR code images can be uploaded for this event.`)
    }

    setIsUploadingQrCodes(true)

    try {
      const payload = new FormData()
      filesToUpload.forEach((file) => {
        payload.append('images', file)
      })

      const result = await uploadEventQrImages({ data: payload })
      updateQrCodeImages((prev) => mergeQrCodeImageUrls(prev, result.urls, MAX_QR_IMAGES))
      event.target.value = ''
    } catch (error) {
      console.error('QR upload failed:', error)
      const errorMessage =
        getLocalizedErrorMessage(error, i18n._(msg`Failed to upload images. Please try again.`))
      alert(errorMessage)
    } finally {
      setIsUploadingQrCodes(false)
    }
  }

  const handleRemoveQrCode = (index: number) => {
    updateQrCodeImages((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleChange = <
    K extends Exclude<keyof EventFormDraft, 'qrCodeImages'>
  >(
    field: K,
    value: EventFormDraft[K]
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value
    }))
  }

  const handleParticipantLimitsChange = (
    participantLimits: EventParticipantLimits
  ) => {
    setFormData((prev) => {
      const maxReserved = participantLimits.maxParticipants - 1
      return {
        ...prev,
        ...participantLimits,
        reservedParticipants:
          participantLimits.maxParticipants < prev.maxParticipants &&
          Number(prev.reservedParticipants) > maxReserved
            ? String(maxReserved)
            : prev.reservedParticipants
      }
    })
  }

  const handleSkillLevelToggle = (skillLevel: SkillLevel) => {
    setFormData((prev) => {
      const currentLevels = prev.allowedSkillLevels
      const isCurrentlyAllowed = currentLevels.includes(skillLevel)

      let newAllowedLevels
      if (isCurrentlyAllowed) {
        // Remove the skill level (but ensure at least one remains)
        newAllowedLevels = currentLevels.filter((level) => level !== skillLevel)
        if (newAllowedLevels.length === 0) {
          // Don't allow removing all skill levels
          return prev
        }
      } else {
        // Add the skill level
        newAllowedLevels = [...currentLevels, skillLevel]
      }

      return {
        ...prev,
        allowedSkillLevels: newAllowedLevels
      }
    })
  }

  const handleVenueSelect = (venueId: string) => {
    handleChange('venueId', venueId)
    const selectedVenue = venues.find((v) => v.id === venueId)
    if (selectedVenue?.currency && !paymentSettingsLocked && formData.paymentMode !== 'fio') {
      handleChange('currency', selectedVenue.currency)
    }
  }

  const handleAddVenue = (venueData: Partial<Venue>) => {
    // In a real app, this would make an API call to create the venue
    const newVenue: Venue = {
      id: `venue-${Date.now()}`,
      ...venueData,
      createdBy: '1', // Current user ID
      isVerified: false,
      rating: undefined,
      totalRatings: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    } as Venue

    setVenues((prev) => [...prev, newVenue])
    handleChange('venueId', newVenue.id)

    console.log('New venue created:', newVenue)
    alert(
      i18n._(msg`Venue created successfully! It will be reviewed by our team before being made available to all users.`)
    )
  }

  const getTotalCancellationParts = () => {
    const totalMinutes =
      formData.cancellationHours * 60 + formData.cancellationMinutes
    if (totalMinutes < 60) {
      return { primary: plural(totalMinutes, { one: "# minute", other: "# minutes" }), secondary: '' }
    } else if (totalMinutes === 60) {
      return { primary: t(i18n)`1 hour`, secondary: '' }
    } else if (totalMinutes % 60 === 0) {
      const hours = Math.floor(totalMinutes / 60)
      return {
        primary: plural(hours, { one: "# hour", other: "# hours" }),
        secondary: ''
      }
    } else {
      const hours = Math.floor(totalMinutes / 60)
      const minutes = totalMinutes % 60
      return {
        primary: plural(hours, { one: "# hour", other: "# hours" }),
        secondary: plural(minutes, { one: "# minute", other: "# minutes" })
      }
    }
  }

  const getCancellationDeadlineTimeLabel = () => {
    if (!formData.date || !formData.startTime) {
      return null
    }
    const startDateTime = new Date(`${formData.date}T${formData.startTime}`)
    if (Number.isNaN(startDateTime.getTime())) {
      return null
    }
    const totalMinutes =
      formData.cancellationHours * 60 + formData.cancellationMinutes
    const deadlineTime = new Date(
      startDateTime.getTime() - totalMinutes * 60 * 1000
    )
    const hours = deadlineTime.getHours().toString().padStart(2, '0')
    const minutes = deadlineTime.getMinutes().toString().padStart(2, '0')
    const timeLabel = `${hours}:${minutes}`
    if (deadlineTime.toDateString() !== startDateTime.toDateString()) {
      return t(i18n)`${timeLabel} (day before)`
    }
    return timeLabel
  }

  const getEndTimeLabel = () => {
    if (!formData.startTime || !formData.duration) {
      return null
    }
    const [hours, minutes] = formData.startTime.split(':').map(Number)
    const durationMinutes = Number(formData.duration)
    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      !Number.isFinite(durationMinutes)
    ) {
      return null
    }
    const totalMinutes = hours * 60 + minutes + durationMinutes
    const dayOffset = Math.floor(totalMinutes / (24 * 60))
    const endMinutes = totalMinutes % (24 * 60)
    const endHours = Math.floor(endMinutes / 60)
    const endMins = endMinutes % 60
    const timeLabel = `${endHours.toString().padStart(2, '0')}:${endMins
      .toString()
      .padStart(2, '0')}`
    if (dayOffset > 0) {
      const days = plural(dayOffset, { one: "# day", other: "# days" })
      return t(i18n)`${timeLabel} (+${days})`
    }
    return timeLabel
  }

  const getPerPlayerCost = () => {
    if (!formData.price) {
      return null
    }
    const totalPrice = Number(formData.price)
    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      return null
    }
    const participants = formData.idealParticipants || formData.minParticipants
    if (!participants) {
      return null
    }
    const perPlayer = totalPrice / participants
    if (!Number.isFinite(perPlayer) || perPlayer <= 0) {
      return null
    }
    return perPlayer
  }

  const selectedVenue = venues.find((venue) => venue.id === formData.venueId)
  const selectedSport = SPORTS.find((sport) => sport.id === formData.sport)
  const cancellationTotalMinutes =
    formData.cancellationHours * 60 + formData.cancellationMinutes
  const cancellationSliderValue = Math.min(1440, Math.max(15, cancellationTotalMinutes))
  const cancellationTimeParts = getTotalCancellationParts()
  const cancellationTimeInline = cancellationTimeParts.secondary
    ? `${cancellationTimeParts.primary} ${cancellationTimeParts.secondary}`
    : cancellationTimeParts.primary
  const cancellationDeadlineTime = getCancellationDeadlineTimeLabel()
  const endTimeLabel = getEndTimeLabel()
  const perPlayerCost = getPerPlayerCost()
  const isDurationPreset = DURATION_PRESETS.includes(formData.duration)

  const minimumPlayers = formData.minParticipants
  const idealPlayers = formData.idealParticipants
  const reservedSpots = Number(formData.reservedParticipants)
  const playerSettings = [
    t(i18n)`Min. ${minimumPlayers} · Ideal ${idealPlayers}`,
    cancellationDeadlineTime
      ? t(i18n)`Deadline at ${cancellationDeadlineTime}`
      : t(i18n)`Check ${cancellationTimeInline} before start`
  ]
  if (reservedSpots > 0) {
    playerSettings.push(t(i18n)`${reservedSpots} reserved`)
  }

  const paymentMode = formData.paymentMode ?? 'manual'
  const requiresAdvancePayment = paymentMode === 'fio' || formData.requirePayment
  const paymentLabel = getEventPaymentModeLabel(paymentMode, formData.requirePayment ?? false)
  const totalPrice = formData.price
  const priceLabel = totalPrice === '' || totalPrice == null
    ? i18n._(msg`No price set`)
    : `${i18n.number(totalPrice)} ${formData.currency}`
  const joinSettings = [
    formData.isPublic ? i18n._(msg`Public`) : i18n._(msg`Invite only`),
    formData.requireSkillLevel
      ? new Intl.ListFormat(i18n.locale).format(formData.allowedSkillLevels.map(getSkillLevelName))
      : i18n._(msg`Open to All Skill Levels`)
  ]
  if (formData.enableCoreGroup) {
    const groupName = coreGroups.find((group) => group.id === formData.coreGroupId)?.name
    joinSettings.push(groupName ? t(i18n)`Early access for ${groupName}` : i18n._(msg`Early access`))
  }

  return (
    <>
      <Card className="mx-auto max-w-3xl animate-slide-up">
        <CardHeader className="px-4 sm:px-6">
          <h2 id={`${formId}-heading`} className="text-2xl font-bold text-gray-900">
            {isEdit ? <Trans>Edit Event</Trans> : <Trans>Create New Event</Trans>}
          </h2>
        </CardHeader>
        <CardContent className="px-4 sm:px-6">
          <form onSubmit={handleSubmit} aria-labelledby={`${formId}-heading`} className="space-y-5">
            <div className="space-y-4">
              <div>
                <label id={`${formId}-sport`} className={FIELD_LABEL}>
                  <Trans>Sport *</Trans>
                </label>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-labelledby={`${formId}-sport ${formId}-selected-sport`}
                      aria-required="true"
                      aria-invalid={!selectedSport}
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-gray-300 px-3 py-2 text-left focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    >
                      <span id={`${formId}-selected-sport`} className="flex items-center gap-2 text-gray-900">
                        {selectedSport ? (
                          <>
                            <SportIcon sport={selectedSport.id} size={18} className="text-primary-600" />
                            {getSportName(selectedSport.id)}
                          </>
                        ) : (
                          <span className="text-gray-500"><Trans>Select a sport</Trans></span>
                        )}
                      </span>
                      <ChevronDown size={16} aria-hidden="true" className="text-gray-500" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-80 w-80 max-w-[calc(100vw-2rem)]">
                    <DropdownMenuRadioGroup
                      value={formData.sport}
                      onValueChange={(sport) => handleChange('sport', sport)}
                    >
                      {SPORTS.map((sport) => (
                        <DropdownMenuRadioItem key={sport.id} value={sport.id} className="gap-2 px-3 py-2">
                          <SportIcon sport={sport.id} className="size-[18px] text-primary-600" />
                          {getSportName(sport.id)}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <fieldset className="min-w-0">
                <legend className={FIELD_LABEL}><Trans>Venue *</Trans></legend>
                {isLoadingVenues ? (
                  <p className="text-sm text-gray-500"><Trans>Loading venues...</Trans></p>
                ) : (
                  <VenueSelector
                    venues={venues}
                    selectedVenueId={formData.venueId}
                    onVenueSelect={handleVenueSelect}
                    onAddVenue={() => setShowAddVenueModal(true)}
                    sportFilter={formData.sport}
                  />
                )}
                {formData.sport && selectedVenue && !selectedVenue.sports.includes(formData.sport) && (
                  <p className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-800">
                    <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <span>
                      <Trans>The selected venue</Trans>{' '}
                      <strong>{selectedVenue.name}</strong> <Trans>does not support</Trans>{' '}
                      <strong>{getSportName(formData.sport)}</strong>.{' '}
                      <Trans>Please select a different sport or choose a different venue.</Trans>
                    </span>
                  </p>
                )}
              </fieldset>

              <div>
                <label htmlFor={`${formId}-title`} className={FIELD_LABEL}>
                  <Trans>Event Title *</Trans>
                </label>
                <input
                  id={`${formId}-title`}
                  type="text"
                  required
                  value={formData.title}
                  onChange={(event) => handleChange('title', event.currentTarget.value)}
                  className={FORM_INPUT}
                  placeholder={i18n._(msg`Sunday Football at the Park`)}
                />
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <div className="min-w-0">
                  <label htmlFor={`${formId}-date`} className={FIELD_LABEL}><Trans>Date *</Trans></label>
                  <input
                    id={`${formId}-date`}
                    type="date"
                    required
                    value={formData.date}
                    onChange={(event) => handleChange('date', event.currentTarget.value)}
                    min={new Date().toISOString().split('T')[0]}
                    className={FORM_INPUT}
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor={`${formId}-time`} className={FIELD_LABEL}><Trans>Start Time *</Trans></label>
                  <input
                    id={`${formId}-time`}
                    type="time"
                    required
                    value={formData.startTime}
                    onChange={(event) => handleChange('startTime', event.currentTarget.value)}
                    className={FORM_INPUT}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <fieldset className="min-w-0">
                  <legend className={FIELD_LABEL}><Trans>Duration (minutes)</Trans></legend>
                  <div className="flex flex-wrap gap-2">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={formData.duration === preset}
                        onClick={() => {
                          handleChange('duration', preset)
                          setShowCustomDuration(false)
                        }}
                        className="min-h-10 rounded-lg border border-gray-300 px-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600 aria-pressed:border-primary-600 aria-pressed:bg-primary-50 aria-pressed:text-primary-800"
                      >
                        <Trans>{preset} min</Trans>
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-expanded={showCustomDuration}
                      aria-controls={showCustomDuration ? `${formId}-custom-duration` : undefined}
                      onClick={() => setShowCustomDuration(!showCustomDuration)}
                      className="min-h-10 rounded-lg border border-gray-300 px-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600 aria-expanded:border-primary-600 aria-expanded:bg-primary-50"
                    >
                      {isDurationPreset ? <Trans>Custom</Trans> : <Trans>{formData.duration} min</Trans>}
                    </button>
                  </div>
                  {showCustomDuration && (
                    <div id={`${formId}-custom-duration`} className="mt-2 rounded-lg bg-gray-50 p-3">
                      <label htmlFor={`${formId}-duration`} className="text-sm font-medium text-gray-700">
                        <Trans>Duration (minutes)</Trans>
                        <span className="ml-2 font-semibold">{formData.duration}</span>
                      </label>
                      <input
                        id={`${formId}-duration`}
                        type="range"
                        value={formData.duration}
                        onChange={(event) => handleChange('duration', event.currentTarget.valueAsNumber)}
                        min={30}
                        max={180}
                        step={10}
                        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-primary-600"
                      />
                    </div>
                  )}
                  {endTimeLabel && <p className="mt-1.5 text-xs text-gray-600"><Trans>Ends at {endTimeLabel}</Trans></p>}
                </fieldset>

                <div>
                  <label htmlFor={`${formId}-maximum`} className={FIELD_LABEL}><Trans>Maximum Players *</Trans></label>
                  <input
                    id={`${formId}-maximum`}
                    type="number"
                    required
                    min={MIN_EVENT_PLAYERS}
                    step={1}
                    value={formData.maxParticipantsInput}
                    onChange={(event) => handleChange('maxParticipantsInput', event.currentTarget.value)}
                    onBlur={({ currentTarget }) => {
                      const maxParticipants = currentTarget.valueAsNumber
                      if (currentTarget.validity.valid && maxParticipants !== formData.maxParticipants) {
                        handleParticipantLimitsChange(normalizeEventParticipantLimits({ ...formData, maxParticipants }))
                      }
                    }}
                    aria-describedby={`${formId}-waitlist`}
                    className={FORM_INPUT}
                  />
                  <p id={`${formId}-waitlist`} className="mt-1.5 text-xs text-gray-600">
                    <Trans>Any extra players will be put on a waitlist</Trans>
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <EventFormSection title={formData.gameRules?.trim() ? <Trans>Game rules</Trans> : <Trans>Add game rules</Trans>}>
                <textarea
                  aria-label={i18n._(msg`Game rules`)}
                  value={formData.gameRules}
                  onChange={(event) => handleChange('gameRules', event.currentTarget.value)}
                  rows={3}
                  className={FORM_INPUT}
                  placeholder={i18n._(msg`No slide tackles, bring light/dark shirt, call your own fouls...`)}
                />
              </EventFormSection>

              <EventFormSection title={<Trans>Players &amp; cancellation</Trans>} preview={playerSettings.join(' · ')}>
                <ParticipantCapacityFields value={formData} onChange={handleParticipantLimitsChange} />
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <div>
                    <label htmlFor={`${formId}-reserved`} className={FIELD_LABEL}><Trans>Reserved spots</Trans></label>
                    <input
                      id={`${formId}-reserved`}
                      type="number"
                      value={formData.reservedParticipants}
                      onChange={(event) => handleChange('reservedParticipants', event.currentTarget.value)}
                      min={0}
                      max={formData.maxParticipants - 1}
                      className={FORM_INPUT}
                    />
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <label htmlFor={`${formId}-cutoff`} className="text-sm font-medium text-gray-700">
                        <Trans>Cancellation Deadline *</Trans>
                      </label>
                      <span className="shrink-0 text-sm font-semibold text-gray-900">{cancellationTimeInline}</span>
                    </div>
                    <input
                      id={`${formId}-cutoff`}
                      type="range"
                      min={15}
                      max={1440}
                      step={15}
                      value={cancellationSliderValue}
                      onChange={(event) => {
                        const total = event.currentTarget.valueAsNumber
                        handleChange('cancellationHours', Math.floor(total / 60))
                        handleChange('cancellationMinutes', total % 60)
                      }}
                      className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-primary-600"
                    />
                    {cancellationDeadlineTime && (
                      <p className="mt-2 text-xs text-gray-600">
                        <Trans>Deadline:</Trans> {cancellationDeadlineTime}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-xs text-gray-600">
                  <Trans>
                    If fewer than the minimum number of players join by the
                    cancellation deadline, the event will be automatically cancelled
                    and all participants will be notified.
                  </Trans>
                </p>
              </EventFormSection>

              <EventFormSection title={<Trans>Payment</Trans>} preview={`${priceLabel} · ${paymentLabel}`}>
                <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
                  <div className="min-w-0">
                    <label htmlFor={`${formId}-price`} className={FIELD_LABEL}><Trans>Total Price</Trans></label>
                    <input
                      id={`${formId}-price`}
                      type="number"
                      disabled={paymentSettingsLocked}
                      required={requiresAdvancePayment}
                      value={formData.price}
                      onChange={(event) => {
                        const value = event.currentTarget.value
                        handleChange('price', value ? Number(value) : '')
                      }}
                      min={requiresAdvancePayment ? 0.5 : 0}
                      step={0.5}
                      className={FORM_INPUT}
                      placeholder="0"
                    />
                    {perPlayerCost && (
                      <p className="mt-1.5 text-xs text-gray-600">
                        <Trans>~{perPlayerCost.toFixed(2)} {formData.currency} per player (based on ideal players)</Trans>
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`${formId}-currency`} className={FIELD_LABEL}><Trans>Currency</Trans></label>
                    <select
                      id={`${formId}-currency`}
                      disabled={paymentSettingsLocked || paymentMode === 'fio'}
                      value={formData.currency}
                      onChange={(event) => handleChange('currency', event.currentTarget.value)}
                      className={FORM_INPUT}
                    >
                      <option value="CZK">CZK (Kč)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor={`${formId}-payment-details`} className={FIELD_LABEL}><Trans>Payment Details</Trans></label>
                    <input
                      id={`${formId}-payment-details`}
                      type="text"
                      value={formData.paymentDetails}
                      onChange={(event) => handleChange('paymentDetails', event.currentTarget.value)}
                      className={FORM_INPUT}
                      placeholder={i18n._(msg`Revolut: @username or cash on spot`)}
                    />
                  </div>
                </div>
                <EventPaymentSettings
                  mode={paymentMode}
                  requirePayment={formData.requirePayment ?? false}
                  disabled={paymentSettingsLocked}
                  currency={formData.currency}
                  fioConnected={!!fio.data?.connected}
                  amountCents={paymentAmountCents}
                  onChange={(paymentMode, requirePayment) => setFormData((previous) => ({
                    ...previous,
                    paymentMode,
                    requirePayment,
                    ...(paymentMode === 'fio' ? { currency: 'CZK' } : {})
                  }))}
                />
              </EventFormSection>

              <EventFormSection title={<Trans>Who can join</Trans>} preview={joinSettings.join(' · ')}>
                <fieldset>
                  <legend className={FIELD_LABEL}><Trans>Visibility</Trans></legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="radio"
                        name="visibility"
                        checked={formData.isPublic}
                        onChange={() => handleChange('isPublic', true)}
                        className="text-primary-600 focus:ring-primary-500"
                      />
                      <Trans>Public (discoverable by everyone)</Trans>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="radio"
                        name="visibility"
                        checked={!formData.isPublic}
                        onChange={() => handleChange('isPublic', false)}
                        className="text-primary-600 focus:ring-primary-500"
                      />
                      <Trans>Private (invite-only)</Trans>
                    </label>
                  </div>
                </fieldset>

                <div className="space-y-2">
                  <Toggle
                    checked={formData.requireSkillLevel}
                    onChange={(checked) => handleChange('requireSkillLevel', checked)}
                  >
                    <Trans>Enforce skill level restrictions</Trans>
                  </Toggle>
                  {formData.requireSkillLevel && (
                    <div className="flex flex-wrap gap-2">
                      {SKILL_LEVELS.map(({ id }) => {
                        const checked = formData.allowedSkillLevels.includes(id)
                        return (
                          <label key={id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 has-checked:border-primary-400 has-checked:bg-primary-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleSkillLevelToggle(id)}
                              disabled={checked && formData.allowedSkillLevels.length === 1}
                              className="rounded text-primary-600 focus:ring-primary-500"
                            />
                            {getSkillLevelName(id)}
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-gray-100 pt-3">
                  <h3 className="text-sm font-semibold text-gray-900"><Trans>Core Group Early Access</Trans></h3>
                  <label className="flex items-start gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={formData.enableCoreGroup}
                      onChange={(event) => handleChange('enableCoreGroup', event.currentTarget.checked)}
                      className="mt-0.5 text-primary-600 focus:ring-primary-500"
                    />
                    <Trans>Enable private preview for selected users before public visibility</Trans>
                  </label>

                  {formData.enableCoreGroup && (
                    <div className="grid gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                          <label htmlFor={`${formId}-core-group`} className={FIELD_LABEL}>
                            <Trans>Core group</Trans>
                          </label>
                          <a href="/manage-core-groups" className="mb-1.5 text-sm text-primary-700 hover:underline">
                            <Trans>Manage groups</Trans>
                          </a>
                        </div>
                        <select
                          id={`${formId}-core-group`}
                          required
                          value={formData.coreGroupId}
                          onChange={(event) => handleChange('coreGroupId', event.currentTarget.value)}
                          className={FORM_INPUT}
                        >
                          <option value=""><Trans>Select a core group</Trans></option>
                          {coreGroups.map((group) => (
                            <option key={group.id} value={group.id}>{group.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`${formId}-access-hours`} className={FIELD_LABEL}>
                          <Trans>Early access duration from now (hours)</Trans>
                        </label>
                        <input
                          id={`${formId}-access-hours`}
                          type="number"
                          min={2}
                          max={24 * 14}
                          required
                          value={formData.coreGroupExclusiveHours}
                          onChange={(event) => handleChange('coreGroupExclusiveHours', event.currentTarget.value)}
                          className={FORM_INPUT}
                        />
                        <p className="mt-1.5 text-xs text-gray-600">
                          <Trans>Set from 2 hours up to 14 days (336 hours), counted from now.</Trans>
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </EventFormSection>

              {isEdit && (
                <EventFormSection title={<Trans>QR Codes</Trans>}>
                <p className="text-sm text-gray-600">
                  <Trans>
                    Upload QR code images for check-in, payment, or event info.
                  </Trans>
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    id={`${formId}-qr-upload`}
                    accept="image/*"
                    multiple
                    onChange={handleQrCodeUpload}
                    disabled={isUploadingQrCodes}
                    className="hidden"
                  />
                  <label
                    htmlFor={`${formId}-qr-upload`}
                    className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 cursor-pointer ${
                      isUploadingQrCodes ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    {isUploadingQrCodes ? (
                      <Trans>Uploading...</Trans>
                    ) : (
                      <Trans>Select Images</Trans>
                    )}
                  </label>
                  <span className="text-xs text-gray-500">
                    <Trans>JPG, PNG up to 10MB each</Trans>
                  </span>
                </div>

                {formData.qrCodeImages.length > 0 ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {formData.qrCodeImages.map((image, index) => (
                      <div
                        key={`${image}-${index}`}
                        className="relative rounded-lg overflow-hidden border border-gray-200 bg-gray-50"
                      >
                        <img
                          src={image}
                          alt={i18n._(msg`QR code image ${index + 1}`)}
                          className="w-full h-40 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveQrCode(index)}
                          className="absolute top-2 right-2 bg-white/90 text-gray-600 hover:text-gray-900 rounded-full p-1 shadow-sm"
                          aria-label={i18n._(msg`Remove`)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">
                    <Trans>No QR codes uploaded yet.</Trans>
                  </p>
                )}
                </EventFormSection>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-gray-200 pt-4">
              {initialData && onCancelEvent && (
                <Button
                  type="button"
                  variant="danger"
                  className="mr-auto"
                  onClick={() => setShowCancelConfirm(true)}
                >
                  <Trans>Cancel Event</Trans>
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onCancel}>
                <Trans>Close</Trans>
              </Button>
              <Button type="submit" variant="primary">
                {isEdit ? <Trans>Update Event</Trans> : <Trans>Create Event</Trans>}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Add Venue Modal */}
      {showAddVenueModal && (
        <AddVenueModal
          isOpen={showAddVenueModal}
          onClose={() => setShowAddVenueModal(false)}
          onSubmit={handleAddVenue}
        />
      )}

      {/* Cancel Event Confirmation Modal */}
      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[3060] p-4">
          <Card className="w-full max-w-md animate-fade-in">
            <CardHeader>
              <h3 className="text-xl font-bold text-red-600"><Trans>Cancel Event?</Trans></h3>
              <p className="text-sm text-gray-600"><Trans>Are you sure you want to cancel this event? This action cannot be undone.</Trans></p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Trans>Cancellation Reason (Optional)</Trans>
                  </label>
                  <textarea
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                    maxLength={1000}
                    disabled={isCancellingEvent}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                    placeholder={i18n._(msg`e.g., Weather conditions, Insufficient players...`)}
                    rows={3}
                  />
                </div>
                <div className="flex justify-end space-x-3">
                  <Button
                    variant="outline"
                    onClick={() => setShowCancelConfirm(false)}
                    disabled={isCancellingEvent}
                  >
                    <Trans>Keep Event</Trans>
                  </Button>
                  <Button
                    variant="danger"
                    disabled={isCancellingEvent}
                    onClick={async () => {
                      if (!onCancelEvent) return

                      try {
                        setIsCancellingEvent(true)
                        await onCancelEvent(cancellationReason.trim() || undefined)
                        setCancellationReason('')
                        setShowCancelConfirm(false)
                      } catch {
                        // The parent shows the relevant error message.
                      } finally {
                        setIsCancellingEvent(false)
                      }
                    }}
                  >
                    {isCancellingEvent ? (
                      <Trans>Cancelling...</Trans>
                    ) : (
                      <Trans>Yes, Cancel Event</Trans>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  )
}
