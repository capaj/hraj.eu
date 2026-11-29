import { and, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import { coreGroupMemberT, eventT } from '../../drizzle/schema'
import type { db } from '../../drizzle/db'
import { getEventClock } from '../utils/eventDateTime'

export async function publicEventVisibility(
  database: Pick<typeof db, 'select'>,
  now: Date,
  viewerId?: string
) {
  const memberships = viewerId
    ? await database
        .select({ coreGroupId: coreGroupMemberT.coreGroupId })
        .from(coreGroupMemberT)
        .where(eq(coreGroupMemberT.userId, viewerId))
    : []

  return and(
    eq(eventT.isPublic, true),
    or(
      isNull(eventT.coreGroupExclusiveUntil),
      lte(eventT.coreGroupExclusiveUntil, now),
      memberships.length > 0
        ? inArray(eventT.coreGroupId, memberships.map(({ coreGroupId }) => coreGroupId))
        : undefined
    )
  )
}

export function eventsStartedBy(now: Date) {
  const { date, time } = getEventClock(now)
  return sql`(${eventT.date} < ${date} or (${eventT.date} = ${date} and ${eventT.startTime} <= ${time}))`
}
