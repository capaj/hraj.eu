import { msg } from '@lingui/core/macro'
import { createFileRoute, redirect, stripSearchParams } from '@tanstack/react-router'
import { i18n } from '~/lib/i18n'
import { pastEventsSearchSchema } from '~/lib/pastEvents'
import { buildSeoMeta, canonicalLink, SITE_NAME, SITE_URL } from '~/lib/seo'
import { PastEventsPage } from '~/pages/PastEventsPage'
import { getPastEventsArchive } from '~/server-functions/getPastEventsArchive'

export const Route = createFileRoute('/past-events')({
  validateSearch: pastEventsSearchSchema,
  search: { middlewares: [stripSearchParams({ page: 1, sort: 'newest' })] },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const archive = await getPastEventsArchive({ data: deps })
    if (archive.page !== deps.page) {
      throw redirect({
        to: '/past-events',
        search: { ...deps, page: archive.page },
        replace: true
      })
    }
    return archive
  },
  head: () => ({
    meta: buildSeoMeta({
      title: `${i18n._(msg`Past Events`)} | ${SITE_NAME}`,
      description: i18n._(msg`Browse past games by sport, venue, and date.`),
      url: `${SITE_URL}/past-events`
    }),
    links: [canonicalLink('/past-events')]
  }),
  component: PastEventsRoute
})

function PastEventsRoute() {
  return <PastEventsPage archive={Route.useLoaderData()} search={Route.useSearch()} />
}
