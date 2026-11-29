import test from 'node:test'
import assert from 'node:assert/strict'
import { coreGroupMemberT, eventT, organizerBlockT, venueT } from '../drizzle/schema.ts'
import { PAST_EVENTS_PAGE_SIZE, pastEventsSearchSchema, RECENT_PAST_EVENTS_LIMIT } from '../src/lib/pastEvents.ts'
import { getEventsHandler } from '../src/server-functions/getEventsHandler.ts'
import { queryPastEventsArchive } from '../src/server-functions/pastEventsArchive.ts'
import { createPaymentTestDatabase } from './fioPglite.mjs'

const now = new Date('2026-10-22T17:30:00Z') // 19:30 in Prague
const pastEvent = {
  title: 'Futsal',
  sport: 'futsal',
  venueId: 'hall',
  date: '2026-10-01',
  startTime: '19:00',
  duration: 60,
  minParticipants: 4,
  maxParticipants: 10,
  cancellationDeadlineMinutes: 120,
  organizerId: 'organizer',
  isPublic: true,
  status: 'completed'
}

test('archive filters, sorts and paginates all visible past events', async (t) => {
  const { database } = await createPaymentTestDatabase(t, [venueT, coreGroupMemberT])
  await database.insert(venueT).values([
    { id: 'hall', name: 'Hala', city: 'Brno' },
    { id: 'court', name: 'Kurt', city: 'Praha' },
    { id: 'private-hall', name: 'Private hall' }
  ])
  await database.insert(coreGroupMemberT).values({ userId: 'anna', coreGroupId: 'group' })
  await database.insert(organizerBlockT).values({ organizerId: 'jan', userId: 'anna' })
  await database.insert(eventT).values([
    ...Array.from({ length: 23 }, (_, index) => ({
      ...pastEvent,
      id: `game-${String(index).padStart(2, '0')}`
    })),
    { ...pastEvent, id: 'started', date: '2026-10-22', startTime: '19:30', status: 'open' },
    { ...pastEvent, id: 'older-today', date: '2026-10-22', startTime: '19:15', status: 'confirmed' },
    { ...pastEvent, id: 'later-today', date: '2026-10-22', startTime: '19:31' },
    { ...pastEvent, id: 'cancelled', date: '2026-10-20', status: 'cancelled', sport: 'volleyball', venueId: 'court' },
    { ...pastEvent, id: 'missing-venue', date: '2026-09-01', venueId: null },
    { ...pastEvent, id: 'private', sport: 'basketball', venueId: 'private-hall', isPublic: false, organizerId: 'anna' },
    { ...pastEvent, id: 'draft', status: 'draft' },
    { ...pastEvent, id: 'exclusive', sport: 'soccer', coreGroupId: 'group', coreGroupExclusiveUntil: new Date('2026-11-01') },
    { ...pastEvent, id: 'blocked', sport: 'netball', organizerId: 'jan' }
  ])

  const loadPage = (input = {}, viewerId) => queryPastEventsArchive(database, pastEventsSearchSchema.parse(input), now, viewerId)
  const first = await loadPage()
  const second = await loadPage({ page: 2 })
  const last = await loadPage({ page: 90 })
  assert.equal(first.total, 28)
  assert.equal(first.pages, 3)
  assert.equal(first.events.length, PAST_EVENTS_PAGE_SIZE)
  assert.equal(second.events.length, PAST_EVENTS_PAGE_SIZE)
  assert.equal(last.page, 3)
  assert.equal(last.events.length, 8)
  assert.deepEqual(first.events.slice(0, 4).map(({ id }) => id), ['started', 'older-today', 'cancelled', 'game-22'])
  const ids = [...first.events, ...second.events, ...last.events].map(({ id }) => id)
  assert.equal(new Set(ids).size, first.total)
  for (const hidden of ['later-today', 'private', 'draft', 'exclusive']) {
    assert.equal(ids.includes(hidden), false)
  }
  assert.equal(last.events.at(-1).venue, null)
  assert.deepEqual(first.sports.sort(), ['futsal', 'netball', 'volleyball'])
  assert.deepEqual(first.venues.map(({ id }) => id).sort(), ['court', 'hall'])

  const oldest = await loadPage({ sort: 'oldest' })
  assert.deepEqual(oldest.events.slice(0, 3).map(({ id }) => id), ['missing-venue', 'blocked', 'game-00'])

  const filtered = await loadPage({ page: 2, venue: 'court', sport: 'volleyball', from: '2026-10-20', through: '2026-10-20' })
  assert.equal(filtered.page, 1)
  assert.equal(filtered.total, 1)
  assert.deepEqual(filtered.events.map(({ id, status, venue }) => [id, status, venue?.city]), [['cancelled', 'cancelled', 'Praha']])
  assert.equal((await loadPage({ venue: 'court', sport: 'futsal' })).total, 0)
  assert.equal((await loadPage({ venue: 'court', from: '2026-10-21' })).total, 0)
  assert.equal((await loadPage({ venue: 'court', through: '2026-10-19' })).total, 0)

  const groupMember = await loadPage({}, 'anna')
  assert.ok(groupMember.sports.includes('soccer'))
  assert.equal(groupMember.sports.includes('netball'), false)
  assert.equal(groupMember.venues.some(({ id }) => id === 'private-hall'), false)
})

test('discovery keeps the three most recent past events even when upcoming events fill the feed', async (t) => {
  const { database } = await createPaymentTestDatabase(t)
  await database.insert(eventT).values([
    ...Array.from({ length: 60 }, (_, index) => ({
      ...pastEvent,
      id: `upcoming-${String(index).padStart(2, '0')}`,
      date: '2026-10-23',
      status: 'open'
    })),
    { ...pastEvent, id: 'newest', date: '2026-10-22', startTime: '19:30' },
    { ...pastEvent, id: 'recent-b', date: '2026-10-21' },
    { ...pastEvent, id: 'recent-a', date: '2026-10-21' },
    { ...pastEvent, id: 'older' },
    { ...pastEvent, id: 'cancelled', date: '2026-10-22', status: 'cancelled' },
    { ...pastEvent, id: 'private', date: '2026-10-22', isPublic: false }
  ])
  const events = await getEventsHandler(database, { pastEventsLimit: RECENT_PAST_EVENTS_LIMIT }, undefined, now)
  assert.equal(events.length, 53)
  assert.ok(events.slice(0, 50).every(({ id }) => id.startsWith('upcoming-')))
  assert.deepEqual(events.slice(50).map(({ id }) => id), ['newest', 'recent-b', 'recent-a'])
})
