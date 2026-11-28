import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { CfWorkerJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/cfworker'
import { eventSearch, type EventSearchInput } from './eventSearch'

export async function handleMcp(request: Request, findGames: (input: EventSearchInput) => Promise<unknown>) {
  const origin = request.headers.get('Origin')
  if (origin && origin !== new URL(request.url).origin) {
    return new Response('Forbidden origin', { status: 403 })
  }

  const server = new McpServer(
    { name: 'eu.hraj/games', version: '1.0.0' },
    { jsonSchemaValidator: new CfWorkerJsonSchemaValidator() }
  )
  server.registerTool(eventSearch.name, {
    description: eventSearch.description,
    inputSchema: eventSearch.input,
    annotations: { readOnlyHint: true }
  }, async (input) => ({
    content: [{ type: 'text', text: JSON.stringify(await findGames(input)) }]
  }))

  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
  await server.connect(transport)
  try {
    return await transport.handleRequest(request)
  } finally {
    await server.close()
  }
}
