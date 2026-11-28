import { and, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import { eventT } from '../../drizzle/schema'
import { eventsVisibleToUser } from './organizerBlockPolicy'

export const eventStart = sql`datetime(${eventT.date} || ' ' || ${eventT.startTime})`

export function publicUpcomingEvents(viewerId?: string) {
  return and(
    eq(eventT.isPublic, true),
    eventsVisibleToUser(viewerId),
    inArray(eventT.status, ['open', 'confirmed']),
    sql`${eventStart} >= datetime('now')`,
    or(isNull(eventT.coreGroupExclusiveUntil), lte(eventT.coreGroupExclusiveUntil, new Date()))
  )
}
