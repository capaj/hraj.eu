import { createServerFn } from '@tanstack/react-start'
import { getRequestDatabase } from './requestDatabase'
import { eventStatuses } from '../../drizzle/schema'
import { z } from 'zod'
import { getEventsHandler } from './getEventsHandler'
import { getEventViewerId } from './eventViewer'

export const getEvents = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        statuses: z
          .array(z.enum(eventStatuses))
          .optional(),
        pastEventsLimit: z.number().int().positive().max(50).optional(),
        includeOwnPrivateEvents: z.boolean().optional()
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const viewerId = await getEventViewerId()
    return getEventsHandler(getRequestDatabase(), data, viewerId)
  })
