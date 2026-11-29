import { useState, type FormEvent } from 'react'
import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { SportIcon } from '~/components/sports/SportIcon'
import { Badge } from '~/components/ui/Badge'
import { Button } from '~/components/ui/Button'
import { getEventStatusName, getSportName } from '~/lib/localizedNames'
import { PAST_EVENTS_PAGE_SIZE, pastEventsSearchSchema, type PastEventsSearch } from '~/lib/pastEvents'
import type { PastEventsArchive } from '~/server-functions/pastEventsArchive'

const fieldClassName = 'h-10 min-w-0 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-200'
const paginationLinkClassName = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600'

type Props = { archive: PastEventsArchive; search: PastEventsSearch }

export function PastEventsPage({ archive, search }: Props) {
  const { i18n } = useLingui()
  const navigate = useNavigate()
  const { events, total, page, pages } = archive
  const first = (page - 1) * PAST_EVENTS_PAGE_SIZE + 1
  const last = first + events.length - 1
  const dateFormat = new Intl.DateTimeFormat(i18n.locale, {
    dateStyle: 'medium',
    timeZone: 'UTC'
  })

  return (
    <main className="pb-12">
      <header className="bg-gradient-to-br from-primary-700 to-secondary-700 py-7 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Link to="/" className="mb-3 inline-flex items-center gap-2 text-sm hover:underline">
            <ArrowLeft size={16} aria-hidden="true" />
            <Trans>Upcoming Events</Trans>
          </Link>
          <h1 className="text-3xl font-bold sm:text-4xl"><Trans>Past Events</Trans></h1>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 px-4 pt-6 sm:px-6">
        <ArchiveFilters
          key={JSON.stringify([search.sport, search.venue, search.from, search.through])}
          archive={archive}
          search={search}
        />

        <section aria-label={i18n._(msg`Past Events`)} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-5">
            {events.length > 0 && (
              <p role="status" className="text-sm font-medium text-gray-700">
                <Trans>Showing {first}–{last} of {total} events</Trans>
              </p>
            )}
            <label className="ml-auto flex items-center gap-2 text-sm text-gray-600 max-sm:ml-0">
              <span className="whitespace-nowrap"><Trans>Sort by:</Trans></span>
              <select
                className={fieldClassName}
                value={search.sort}
                onChange={(event) => {
                  const sort = event.target.value === 'oldest' ? 'oldest' : 'newest'
                  void navigate({ to: '.', search: { ...search, sort, page: 1 }, resetScroll: false })
                }}
              >
                <option value="newest">{i18n._(msg`Newest First`)}</option>
                <option value="oldest">{i18n._(msg`Oldest First`)}</option>
              </select>
            </label>
          </div>

          {events.length === 0 ? (
            <p role="status" className="px-4 py-10 text-center text-sm text-gray-600">
              {search.sport || search.venue || search.from || search.through
                ? <Trans>No past events match these filters.</Trans>
                : <Trans>No past events to show.</Trans>}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {events.map((event) => (
                <li key={event.id}>
                  <Link
                    to="/events/$eventId"
                    params={{ eventId: event.id }}
                    preload={false}
                    className="group flex items-center gap-3 px-4 py-3 hover:bg-primary-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600 sm:gap-4 sm:px-5"
                  >
                    <span className="grid size-10 shrink-0 place-items-center self-start rounded-lg bg-primary-50 text-primary-800 sm:self-center">
                      <SportIcon sport={event.sport} size={20} />
                    </span>
                    <div className="grid min-w-0 flex-1 items-center gap-1 sm:grid-cols-[minmax(0,1.3fr)_9rem_minmax(0,1fr)] sm:gap-4">
                      <div className="min-w-0">
                        <p className="font-semibold break-words text-gray-900 group-hover:text-primary-800">{event.title}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
                          {getSportName(event.sport)}
                          {event.status === 'cancelled' && <Badge variant="error" size="sm">{getEventStatusName(event.status)}</Badge>}
                        </div>
                      </div>
                      <time className="text-sm whitespace-nowrap text-gray-600" dateTime={`${event.date}T${event.startTime}`}>
                        {dateFormat.format(new Date(event.date))} · {event.startTime}
                      </time>
                      <p className="flex min-w-0 items-center gap-1.5 text-sm text-gray-600">
                        <MapPin size={14} className="shrink-0" aria-hidden="true" />
                        <span className="break-words">
                          {event.venue ? [event.venue.name, event.venue.city].filter(Boolean).join(', ') : i18n._(msg`Location TBD`)}
                        </span>
                      </p>
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-gray-400 group-hover:text-primary-700" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label={i18n._(msg`Event history pages`)} className="grid grid-cols-3 items-center gap-2 border-t border-gray-200 px-4 py-3 sm:px-5">
              <div className="flex justify-start">
                {page > 1 && (
                  <Link to="." search={{ ...search, page: page - 1 }} className={paginationLinkClassName} rel="prev">
                    <ChevronLeft size={16} aria-hidden="true" />
                    <Trans>Previous</Trans>
                  </Link>
                )}
              </div>
              <span className="text-center text-sm text-gray-600">
                <Trans>Page {page} of {pages}</Trans>
              </span>
              <div className="flex justify-end">
                {page < pages && (
                  <Link to="." search={{ ...search, page: page + 1 }} className={paginationLinkClassName} rel="next">
                    <Trans>Next</Trans>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </nav>
          )}
        </section>
      </div>
    </main>
  )
}

function ArchiveFilters({ archive, search }: Props) {
  const { i18n } = useLingui()
  const navigate = useNavigate()
  const [from, setFrom] = useState(search.from ?? '')
  const sports = archive.sports.map((id) => ({ id, name: getSportName(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, i18n.locale))
  const venues = archive.venues.map((venue) => ({
    id: venue.id,
    label: [venue.name, venue.city].filter(Boolean).join(', ')
  })).sort((a, b) => a.label.localeCompare(b.label, i18n.locale))
  const hasFilters = search.sport || search.venue || search.from || search.through

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const search = pastEventsSearchSchema.parse(
      Object.fromEntries(new FormData(event.currentTarget))
    )
    void navigate({
      to: '.',
      search,
      resetScroll: false
    })
  }

  return (
    <form onSubmit={applyFilters} method="get" aria-label={i18n._(msg`Filters`)} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <input type="hidden" name="sort" value={search.sort} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="col-span-2 block min-w-0 space-y-1.5 text-sm font-medium text-gray-700 sm:col-span-1">
          <span><Trans>Sport</Trans></span>
          <select className={fieldClassName} name="sport" defaultValue={search.sport ?? ''}>
            <option value="">{i18n._(msg`All sports`)}</option>
            {search.sport && !sports.some(({ id }) => id === search.sport) && <option value={search.sport}>{getSportName(search.sport)}</option>}
            {sports.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="col-span-2 block min-w-0 space-y-1.5 text-sm font-medium text-gray-700 sm:col-span-1">
          <span><Trans>Venue</Trans></span>
          <select className={fieldClassName} name="venue" defaultValue={search.venue ?? ''}>
            <option value="">{i18n._(msg`All venues`)}</option>
            {search.venue && !venues.some(({ id }) => id === search.venue) && <option value={search.venue}>{i18n._(msg`Unavailable venue`)}</option>}
            {venues.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="block min-w-0 space-y-1.5 text-sm font-medium text-gray-700">
          <span><Trans>From date</Trans></span>
          <input className={fieldClassName} type="date" name="from" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="block min-w-0 space-y-1.5 text-sm font-medium text-gray-700">
          <span><Trans>Through date</Trans></span>
          <input className={fieldClassName} type="date" name="through" min={from || undefined} defaultValue={search.through ?? ''} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button className="min-h-10" type="submit"><Trans>Apply filters</Trans></Button>
        {hasFilters && (
          <Link to="." search={{ sort: search.sort }} resetScroll={false} className="text-sm font-medium text-primary-800 hover:underline">
            <Trans>Clear filters</Trans>
          </Link>
        )}
      </div>
    </form>
  )
}
