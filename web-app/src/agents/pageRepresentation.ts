import Negotiator from 'negotiator'

const discoveryLinks = [
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</api/openapi.json>; rel="service-desc"',
  '</.well-known/agent-skills/find-games/SKILL.md>; rel="service-doc"'
].join(', ')

export async function servePage(request: Request, render: (request: Request) => Promise<Response>) {
  const { pathname } = new URL(request.url)
  // API routes, framework RPCs and files have their own representations.
  const isPage = !/^\/(api|_serverFn|\.well-known)(\/|$)/.test(pathname) && pathname !== '/sitemap.xml'
  if (!isPage || (request.method !== 'GET' && request.method !== 'HEAD')) {
    return render(request)
  }

  const accept = request.headers.get('Accept') ?? '*/*'
  const markdown = new Negotiator({ headers: { accept } }).mediaType(['text/html', 'text/markdown']) === 'text/markdown'
  let pageRequest = request
  if (markdown) {
    const headers = new Headers(request.headers)
    headers.set('Accept', 'text/html')
    pageRequest = new Request(request, { headers })
  }
  const response = await render(pageRequest)
  const headers = new Headers(response.headers)
  if (pathname === '/') headers.append('Link', discoveryLinks)
  if (!headers.get('Vary')?.split(',').some(value => ['accept', '*'].includes(value.trim().toLowerCase()))) {
    headers.append('Vary', 'Accept')
  }
  let body: BodyInit | null = response.body
  if (markdown && headers.get('Content-Type')?.startsWith('text/html')) {
    headers.set('Content-Type', 'text/markdown; charset=utf-8')
    for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Content-Digest']) headers.delete(name)
    if (request.method === 'GET') {
      const { NodeHtmlMarkdown } = await import('node-html-markdown')
      const text = NodeHtmlMarkdown.translate(await response.text(), {
        ignore: ['svg', 'template', 'noscript']
      })
      body = text + '\n'
      // Estimate tokens from the final Markdown, including the trailing newline.
      headers.set('x-markdown-tokens', String(Math.ceil(body.length / 4)))
    }
  }
  return new Response(request.method === 'HEAD' ? null : body, {
    status: response.status,
    statusText: response.statusText,
    headers
  })
}
