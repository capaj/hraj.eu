import { z } from 'zod'

export const eventSearch = {
  name: 'find_games',
  description: 'Find up to 50 upcoming public sports games on hraj.eu, earliest first. Optionally filter by city and sport.',
  input: z.strictObject({
    city: z.string().trim().min(1).max(100).optional().describe('Venue city, for example Brno'),
    sport: z.string().trim().min(1).max(100).optional().describe('Sport identifier, for example futsal')
  })
}

export type EventSearchInput = z.infer<typeof eventSearch.input>
