import { useId } from 'react'
import { Trans } from '@lingui/react/macro'
import {
  MIN_EVENT_PLAYERS,
  normalizeEventParticipantLimits,
  type EventParticipantLimits
} from '~/utils/eventParticipantLimits'

interface ParticipantCapacityFieldsProps {
  value: EventParticipantLimits
  onChange: (value: EventParticipantLimits) => void
}

export function ParticipantCapacityFields({
  value,
  onChange
}: ParticipantCapacityFieldsProps) {
  const id = useId()
  const rangesDisabled = value.maxParticipants === MIN_EVENT_PLAYERS
  const sliderClassName = 'mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-primary-600 disabled:cursor-not-allowed disabled:opacity-50'

  const updateParticipantLimit = (
    field: 'minParticipants' | 'idealParticipants',
    nextValue: number
  ) => {
    onChange(normalizeEventParticipantLimits({ ...value, [field]: nextValue }))
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${id}-minimum`} className="text-sm font-medium text-gray-700">
            <Trans>Minimum Players *</Trans>
          </label>
          <span className="font-semibold text-gray-900">{value.minParticipants}</span>
        </div>
        <input
          id={`${id}-minimum`}
          type="range"
          value={value.minParticipants}
          min={MIN_EVENT_PLAYERS}
          max={value.maxParticipants}
          step="1"
          disabled={rangesDisabled}
          onChange={(event) => updateParticipantLimit('minParticipants', event.currentTarget.valueAsNumber)}
          className={sliderClassName}
        />
        <p className="mt-2 text-xs text-gray-600">
          <Trans>Required to confirm event</Trans>
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${id}-ideal`} className="text-sm font-medium text-gray-700">
            <Trans>Ideal Players *</Trans>
          </label>
          <span className="font-semibold text-gray-900">{value.idealParticipants}</span>
        </div>
        <input
          id={`${id}-ideal`}
          type="range"
          value={value.idealParticipants}
          min={value.minParticipants}
          max={value.maxParticipants}
          step="1"
          disabled={rangesDisabled}
          onChange={(event) => updateParticipantLimit('idealParticipants', event.currentTarget.valueAsNumber)}
          className={sliderClassName}
        />
        <p className="mt-2 text-xs text-gray-600">
          <Trans>Perfect number for the best game</Trans>
        </p>
      </div>
    </div>
  )
}
