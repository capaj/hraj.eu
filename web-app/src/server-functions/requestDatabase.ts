import { getRequest } from '@tanstack/react-start/server'
import { createDatabase } from '../../drizzle/db'

// The libSQL client queues pending queries. A Worker invocation can only
// complete I/O owned by that request, including during concurrent SSR.
const databases = new WeakMap<Request, ReturnType<typeof createDatabase>>()

export function getRequestDatabase() {
  const request = getRequest()
  let database = databases.get(request)
  if (!database) {
    database = createDatabase()
    databases.set(request, database)
  }
  return database
}
