import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ArrowRight, History } from 'lucide-react'
import { RECENT_PAST_EVENTS_LIMIT } from '~/lib/pastEvents'
import type { Event, Venue } from '~/types'
import { EventCard } from './EventCard'

type Props = {
  events: Event[]
  venues: Venue[]
  onView?: (eventId: string) => void
}

export function RecentPastEvents({ events, venues, onView }: Props) {
  const recentEvents = [...events].sort((a, b) =>
    b.date.getTime() - a.date.getTime() ||
    b.startTime.localeCompare(a.startTime) ||
    b.id.localeCompare(a.id)
  ).slice(0, RECENT_PAST_EVENTS_LIMIT)

  return (
    <section aria-labelledby="recent-past-events-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recent-past-events-heading" className="flex items-center gap-2 text-xl font-semibold text-white">
          <History size={20} aria-hidden="true" />
          <Trans>Past Events</Trans>
        </h2>
        <Link
          to="/past-events"
          className="inline-flex items-center gap-2 rounded-lg border border-white/40 bg-white/10 px-3 py-2 text-sm font-medium text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Trans>View all past events</Trans>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {recentEvents.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {recentEvents.map((event) => (
            <div key={event.id} id={`event-${event.id}`}>
              <EventCard event={event} venues={venues} onView={onView} isPastEvent />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
