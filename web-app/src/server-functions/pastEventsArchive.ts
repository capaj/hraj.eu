import { and, asc, count, desc, eq, gte, inArray, lte } from 'drizzle-orm'
import type { db } from '../../drizzle/db'
import { eventStatuses, eventT, venueT } from '../../drizzle/schema'
import { PAST_EVENTS_PAGE_SIZE, type PastEventsSearch } from '../lib/pastEvents'
import { eventsStartedBy, publicEventVisibility } from './eventListingQueries'
import { eventsVisibleToUser } from './organizerBlockPolicy'

const venueColumns = { id: venueT.id, name: venueT.name, city: venueT.city }

export async function queryPastEventsArchive(
  database: Pick<typeof db, 'select' | 'selectDistinct'>,
  search: PastEventsSearch,
  now = new Date(),
  viewerId?: string
) {
  const visibleEvents = and(
    await publicEventVisibility(database, now, viewerId),
    eventsVisibleToUser(viewerId),
    inArray(eventT.status, eventStatuses),
    eventsStartedBy(now)
  )
  const matchingEvents = and(
    visibleEvents,
    search.sport ? eq(eventT.sport, search.sport) : undefined,
    search.venue ? eq(eventT.venueId, search.venue) : undefined,
    search.from ? gte(eventT.date, search.from) : undefined,
    search.through ? lte(eventT.date, search.through) : undefined
  )

  const [[{ total }], filterOptions] = await Promise.all([
    database.select({ total: count() }).from(eventT).where(matchingEvents),
    database
      .selectDistinct({ sport: eventT.sport, venue: venueColumns })
      .from(eventT)
      .leftJoin(venueT, eq(eventT.venueId, venueT.id))
      .where(visibleEvents)
  ])

  const sports = new Set<string>()
  const venues = new Map<string, NonNullable<(typeof filterOptions)[number]['venue']>>()
  for (const { sport, venue } of filterOptions) {
    sports.add(sport)
    if (venue) venues.set(venue.id, venue)
  }

  const pages = Math.max(1, Math.ceil(total / PAST_EVENTS_PAGE_SIZE))
  const page = Math.min(search.page, pages)
  const order = search.sort === 'oldest' ? asc : desc
  const events = total === 0
    ? []
    : await database
        .select({
          id: eventT.id,
          title: eventT.title,
          sport: eventT.sport,
          date: eventT.date,
          startTime: eventT.startTime,
          status: eventT.status,
          venue: venueColumns
        })
        .from(eventT)
        .leftJoin(venueT, eq(eventT.venueId, venueT.id))
        .where(matchingEvents)
        .orderBy(order(eventT.date), order(eventT.startTime), order(eventT.id))
        .limit(PAST_EVENTS_PAGE_SIZE)
        .offset((page - 1) * PAST_EVENTS_PAGE_SIZE)

  return { events, total, page, pages, sports: [...sports], venues: [...venues.values()] }
}

export type PastEventsArchive = Awaited<ReturnType<typeof queryPastEventsArchive>>
