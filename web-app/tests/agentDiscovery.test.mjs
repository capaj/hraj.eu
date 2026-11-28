import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { servePage } from '../src/agents/pageRepresentation.ts'
import { handleMcp } from '../src/agents/mcp.server.ts'

test('the skills index authenticates the exact published Markdown', async () => {
  const assets = new URL('../public/', import.meta.url)
  const index = JSON.parse(await readFile(new URL('.well-known/agent-skills/index.json', assets)))
  for (const skill of index.skills) {
    const bytes = await readFile(new URL(skill.url.slice(1), assets))
    assert.equal(skill.digest, 'sha256:' + createHash('sha256').update(bytes).digest('hex'))
  }
})

test('homepage negotiates the rendered body and preserves privacy and discovery headers', async () => {
  for (const [accept, expectedType] of [
    ['text/markdown', 'text/markdown'],
    ['text/markdown;q=0.2, text/html', 'text/html'],
    ['text/markdown;q=0, */*', 'text/html'],
    ['*/*', 'text/html']
  ]) {
    const request = new Request('https://hraj.eu/', { headers: { accept, cookie: 'test=1' } })
    const response = await servePage(request, async forwarded => {
      assert.equal(forwarded.headers.get('cookie'), 'test=1')
      if (expectedType === 'text/markdown') assert.equal(forwarded.headers.get('accept'), 'text/html')
      return new Response('<h1>Public games</h1><script>private_hydration_payload</script>', {
        headers: { 'Content-Type': 'text/html', Vary: 'Cookie', 'Cache-Control': 'private, no-store' }
      })
    })
    assert.match(response.headers.get('Link'), /rel="api-catalog"/)
    assert.equal(response.headers.get('Vary'), 'Cookie, Accept')
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(response.headers.get('Content-Type').split(';')[0], expectedType)
    if (expectedType === 'text/markdown') assert.equal(await response.text(), '# Public games\n')
  }
})

test('the advertised MCP server initializes, lists and executes the read-only search', async () => {
  async function rpc(method, params) {
    const request = new Request('https://hraj.eu/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    })
    const response = await handleMcp(request, async input => {
      assert.deepEqual(input, { city: 'Brno' })
      return [{ title: 'Fixture futsal' }]
    })
    assert.equal(response.status, 200)
    return (await response.json()).result
  }

  const { serverInfo, capabilities } = JSON.parse(await readFile(
    new URL('../public/.well-known/mcp/server-card.json', import.meta.url)
  ))
  const init = await rpc('initialize', {
    protocolVersion: '2025-11-25', clientInfo: { name: 'test', version: '1' }, capabilities: {}
  })
  assert.deepEqual(init.serverInfo, serverInfo)
  assert.deepEqual(init.capabilities, capabilities)
  const { tools } = await rpc('tools/list', {})
  assert.deepEqual(tools.map(tool => tool.name), ['find_games'])
  const result = await rpc('tools/call', { name: 'find_games', arguments: { city: 'Brno' } })
  assert.deepEqual(JSON.parse(result.content[0].text), [{ title: 'Fixture futsal' }])
})
