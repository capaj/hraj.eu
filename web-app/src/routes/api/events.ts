import { createFileRoute } from '@tanstack/react-router'
import { eventSearch } from '~/agents/eventSearch'
import { findGames } from '~/agents/findGames.server'

export const Route = createFileRoute('/api/events')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const query = Object.fromEntries(new URL(request.url).searchParams)
        const input = eventSearch.input.safeParse(query)
        if (!input.success) {
          return Response.json({ error: input.error.issues }, { status: 400 })
        }
        return Response.json(await findGames(input.data), {
          headers: { 'Cache-Control': 'private, no-store' }
        })
      }
    }
  }
})
