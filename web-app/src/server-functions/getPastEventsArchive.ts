import { createServerFn } from '@tanstack/react-start'
import { pastEventsSearchSchema } from '../lib/pastEvents'
import { getEventViewerId } from './eventViewer'
import { queryPastEventsArchive } from './pastEventsArchive'
import { getRequestDatabase } from './requestDatabase'

export const getPastEventsArchive = createServerFn({ method: 'GET' })
  .validator(pastEventsSearchSchema)
  .handler(async ({ data }) => {
    const viewerId = await getEventViewerId()
    return queryPastEventsArchive(getRequestDatabase(), data, new Date(), viewerId)
  })
