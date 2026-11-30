import { useState } from 'react'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { CreateEventForm, type CreateEventFormData } from '~/components/events/CreateEventForm'
import type { Venue } from '~/types'

export const Route = createFileRoute('/scenarios/create-event-form')({
  validateSearch: (search) => ({ blank: search.blank === true }),
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: CreateEventFormScenario
})

const letnany: Venue = {
  id: 'letnany',
  name: 'Sportovní areál Letňany',
  address: 'Tupolevova 710',
  city: 'Praha',
  country: 'CZ',
  lat: 50.126,
  lng: 14.507,
  type: 'outdoor',
  sports: ['volleyball'],
  facilities: ['parking'],
  photos: [],
  price: 0,
  currency: 'CZK',
  createdBy: 'organizer',
  isVerified: true,
  createdAt: new Date('2026-10-01'),
  updatedAt: new Date('2026-10-01')
}
const cakovice: Venue = {
  ...letnany,
  id: 'cakovice',
  name: 'Sportovní hala Čakovice',
  address: 'Cukrovarská 1',
  lat: 50.153,
  lng: 14.525,
  type: 'indoor'
}
const initialData: Partial<CreateEventFormData> = {
  title: 'Večerní volejbal v Letňanech',
  sport: 'volleyball',
  venueId: letnany.id,
  startTime: '18:30',
  maxParticipants: 12,
  idealParticipants: 12,
  minParticipants: 8
}
const loadOptions = async () => ({
  venues: [letnany, cakovice],
  coreGroups: [{ id: 'regulars', name: 'Stálí hráči', userIds: ['player'] }]
})

function CreateEventFormScenario() {
  const { blank } = Route.useSearch()
  const [submitted, setSubmitted] = useState('')

  return (
    <main className="min-h-screen bg-gradient-to-br from-primary-600 to-secondary-600 py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <output aria-label="Submitted event" className="sr-only">{submitted}</output>
        <CreateEventForm
          isEdit={false}
          initialData={blank ? undefined : initialData}
          loadOptions={loadOptions}
          onCancel={() => {}}
          onSubmit={(data) => setSubmitted(JSON.stringify(data))}
        />
      </div>
    </main>
  )
}
