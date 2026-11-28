import { and, eq, sql } from 'drizzle-orm'
import { getRequestDatabase } from '../server-functions/requestDatabase'
import { eventT, venueT } from '../../drizzle/schema'
import { getEventViewerId } from '../server-functions/eventViewer'
import { eventStart, publicUpcomingEvents } from '../server-functions/publicUpcomingEvents'
import type { EventSearchInput } from './eventSearch'

export async function findGames({ city, sport }: EventSearchInput) {
  const viewerId = await getEventViewerId()
  const rows = await getRequestDatabase().select({
    id: eventT.id,
    title: eventT.title,
    sport: eventT.sport,
    date: eventT.date,
    startTime: eventT.startTime,
    venue: venueT.name,
    city: venueT.city
  }).from(eventT)
    .leftJoin(venueT, eq(eventT.venueId, venueT.id))
    .where(and(
      publicUpcomingEvents(viewerId),
      city ? eq(sql`${venueT.city} COLLATE NOCASE`, city) : undefined,
      sport ? eq(eventT.sport, sport) : undefined
    ))
    .orderBy(eventStart, eventT.id)
    .limit(50)

  return rows.map(({ id, ...game }) => ({
    ...game,
    url: `https://hraj.eu/events/${encodeURIComponent(id)}`
  }))
}
