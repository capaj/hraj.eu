import { z } from 'zod'
import { eventSearch, type EventSearchInput } from './eventSearch'

async function findGames(input: EventSearchInput) {
  const params = new URLSearchParams(eventSearch.input.parse(input))
  const response = await fetch(`/api/events?${params}`)
  if (!response.ok) throw new Error(`Event search returned HTTP ${response.status}`)
  return { content: [{ type: 'text', text: JSON.stringify(await response.json()) }] }
}

const createTool = () => ({
  name: eventSearch.name,
  description: eventSearch.description,
  inputSchema: z.toJSONSchema(eventSearch.input),
  annotations: { readOnlyHint: true },
  execute: findGames
})

type WebMcpHost = {
  modelContext?: {
    registerTool(toolDefinition: ReturnType<typeof createTool>, options: { signal: AbortSignal }): Promise<void> | void
  }
}

export function registerGameSearch() {
  const context = (document as WebMcpHost).modelContext ?? (navigator as WebMcpHost).modelContext
  if (!context?.registerTool) return
  const controller = new AbortController()
  async function register() {
    await context?.registerTool(createTool(), { signal: controller.signal })
  }
  void register().catch(error => {
    if (!controller.signal.aborted) console.error('WebMCP game search registration failed', error)
  })
  return () => controller.abort()
}
