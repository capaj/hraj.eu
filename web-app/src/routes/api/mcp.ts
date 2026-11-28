import { createFileRoute } from '@tanstack/react-router'
import { handleMcp } from '~/agents/mcp.server'
import { findGames } from '~/agents/findGames.server'

export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: {
      POST: ({ request }) => handleMcp(request, findGames),
      GET: () => new Response(null, { status: 405, headers: { Allow: 'POST' } })
    }
  }
})
