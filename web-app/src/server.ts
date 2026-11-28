import start, { createServerEntry } from '@tanstack/react-start/server-entry'
import { servePage } from './agents/pageRepresentation'

export default createServerEntry({
  fetch: (request, options) => servePage(request, async page => start.fetch(page, options))
})
