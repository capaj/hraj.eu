import { useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import {
  CreateEventForm,
  type CreateEventFormData
} from '~/components/events/CreateEventForm'
import { AddVenueModal } from '~/components/venues/AddVenueModal'
import type { Venue } from '~/types'

export const Route = createFileRoute('/scenarios/participant-capacity')({
  validateSearch: (search) => ({ venue: search.venue === true }),
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound()
    }
  },
  component: ParticipantCapacityScenario
})

const venue: Venue = {
  id: 'letnany',
  name: 'Sportovní areál Letňany',
  address: 'Tupolevova 710',
  city: 'Praha',
  country: 'CZ',
  lat: 50.126,
  lng: 14.507,
  type: 'outdoor',
  sports: ['volleyball'],
  facilities: [],
  photos: [],
  price: 0,
  currency: 'CZK',
  createdBy: 'organizer',
  isVerified: true,
  createdAt: new Date('2026-10-01'),
  updatedAt: new Date('2026-10-01')
}
const initialData: Partial<CreateEventFormData> = {
  title: 'Volejbal v Letňanech',
  sport: 'volleyball',
  venueId: venue.id,
  minParticipants: 2,
  idealParticipants: 2,
  maxParticipants: 2
}
const loadOptions = async () => ({
  venues: [venue],
  coreGroups: [{ id: 'regulars', name: 'Stálí hráči', userIds: ['player'] }]
})
const loadMapsApiKey = async () => ''

function ParticipantCapacityScenario() {
  const { venue: showVenue } = Route.useSearch()
  const [submitted, setSubmitted] = useState('')

  if (showVenue) {
    return (
      <AddVenueModal
        isOpen
        loadMapsApiKey={loadMapsApiKey}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-primary-600 to-secondary-600 py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <output aria-label="Submitted event values">{submitted}</output>
        <CreateEventForm
          isEdit={false}
          initialData={initialData}
          loadOptions={loadOptions}
          onCancel={() => {}}
          onSubmit={({
            maxParticipants,
            minParticipants,
            idealParticipants,
            reservedParticipants,
            coreGroupExclusiveHours,
            price
          }) => setSubmitted(JSON.stringify({
            maxParticipants,
            minParticipants,
            idealParticipants,
            reservedParticipants,
            coreGroupExclusiveHours,
            price
          }))}
        />
      </div>
    </main>
  )
}
