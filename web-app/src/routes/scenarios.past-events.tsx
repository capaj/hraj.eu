import { createFileRoute, notFound, redirect, stripSearchParams } from '@tanstack/react-router'
import { z } from 'zod'
import { RecentPastEvents } from '~/components/events/RecentPastEvents'
import { PAST_EVENTS_PAGE_SIZE, pastEventsSearchSchema } from '~/lib/pastEvents'
import { PastEventsPage } from '~/pages/PastEventsPage'
import type { PastEventsArchive } from '~/server-functions/pastEventsArchive'
import type { Event, Venue } from '~/types'

export const Route = createFileRoute('/scenarios/past-events')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  validateSearch: pastEventsSearchSchema.extend({ preview: z.boolean().optional() }),
  search: { middlewares: [stripSearchParams({ page: 1, sort: 'newest' })] },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }): PastEventsArchive => {
    const matching = history.filter((event) => (
      (!deps.sport || event.sport === deps.sport) &&
      (!deps.venue || event.venue?.id === deps.venue) &&
      (!deps.from || event.date >= deps.from) &&
      (!deps.through || event.date <= deps.through)
    ))
    if (deps.sort === 'oldest') matching.reverse()
    const total = matching.length
    const pages = Math.max(1, Math.ceil(total / PAST_EVENTS_PAGE_SIZE))
    if (deps.page > pages) {
      throw redirect({ to: '/scenarios/past-events', search: { ...deps, page: pages }, replace: true })
    }
    return {
      events: matching.slice((deps.page - 1) * PAST_EVENTS_PAGE_SIZE, deps.page * PAST_EVENTS_PAGE_SIZE),
      page: deps.page,
      total,
      pages,
      sports: [...new Set(history.map(({ sport }) => sport))],
      venues
    }
  },
  component: PastEventsScenario
})

const venues = [
  { id: 'janouskova', name: 'Hala Janouškova', city: 'Brno', address: 'Janouškova 2' },
  { id: 'kotlarska', name: 'Tělocvična Kotlářská', city: 'Brno', address: 'Kotlářská 4' },
  { id: 'luzanky', name: 'Sportcentrum Lužánky', city: 'Brno', address: 'Sportovní 2a' },
  { id: 'kounicova', name: 'Sportovní hala Kounicova', city: 'Brno', address: 'Kounicova 686' },
  { id: 'pankrac', name: 'Beachklub Pankrác', city: 'Praha', address: 'Horáčkova 1100' }
]

const schedules = [
  { title: 'Futsal v Černých Polích', sport: 'futsal', venue: venues[0], startTime: '19:00' },
  { title: 'Volejbal za Lužánkami', sport: 'volleyball', venue: venues[2], startTime: '18:30' },
  { title: 'Futsal v menší hale', sport: 'futsal', venue: venues[1], startTime: '20:00' },
  { title: 'Basketbal na Kounicově', sport: 'basketball', venue: venues[3], startTime: '18:00' },
  { title: 'Futsal po práci', sport: 'futsal', venue: venues[0], startTime: '19:30' },
  { title: 'Beach volejbal na Pankráci', sport: 'beach-volleyball', venue: venues[4], startTime: '16:00' },
  { title: 'Futsal na Kotlářské', sport: 'futsal', venue: venues[1], startTime: '19:00' },
  { title: 'Volejbal pro radost', sport: 'volleyball', venue: venues[2], startTime: '18:00' }
]

const history: PastEventsArchive['events'] = Array.from({ length: 27 }, (_, index) => ({
  ...schedules[index % schedules.length],
  id: `scenario-past-event-${index + 1}`,
  date: new Date(Date.UTC(2026, 9, 21 - index * 2)).toISOString().slice(0, 10),
  status: index === 3 ? 'cancelled' : 'completed'
}))

const recentEvents = history.filter(({ status }) => status !== 'cancelled').slice(0, 5).reverse()
  .map((event): Event => ({
    ...event,
    date: new Date(event.date),
    description: '',
    venueId: event.venue?.id ?? '',
    duration: 60,
    minParticipants: 6,
    idealParticipants: 10,
    maxParticipants: 12,
    cutoffTime: new Date(event.date),
    price: 800,
    isPublic: true,
    organizerId: 'scenario',
    participants: Array.from({ length: 10 }, (_, index) => `player-${index}`),
    waitlist: [],
    participantPlusOnes: {},
    createdAt: new Date(event.date),
    updatedAt: new Date(event.date)
  }))

const recentVenues = venues.map((venue): Venue => ({
  ...venue,
  country: 'Česko',
  lat: 0,
  lng: 0,
  type: 'indoor',
  sports: [],
  facilities: [],
  photos: [],
  price: 0,
  currency: 'CZK',
  createdBy: 'scenario',
  isVerified: true,
  createdAt: new Date('2026-08-01'),
  updatedAt: new Date('2026-08-01')
}))

function PastEventsScenario() {
  const search = Route.useSearch()
  const archive = Route.useLoaderData()

  if (search.preview) {
    return (
      <main className="bg-gradient-to-br from-primary-600 to-secondary-600 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RecentPastEvents events={recentEvents} venues={recentVenues} />
        </div>
      </main>
    )
  }

  return <PastEventsPage archive={archive} search={search} />
}
