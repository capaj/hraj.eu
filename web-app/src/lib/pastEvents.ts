import { z } from 'zod'

export const RECENT_PAST_EVENTS_LIMIT = 3
export const PAST_EVENTS_PAGE_SIZE = 10

const filterValue = z.string().min(1).max(128).optional().catch(undefined)
const filterDate = z.iso.date().optional().catch(undefined)

export const pastEventsSearchSchema = z.object({
  page: z.number().int().positive().default(1).catch(1),
  sort: z.enum(['newest', 'oldest']).default('newest').catch('newest'),
  sport: filterValue,
  venue: filterValue,
  from: filterDate,
  through: filterDate
})

export type PastEventsSearch = z.infer<typeof pastEventsSearchSchema>
