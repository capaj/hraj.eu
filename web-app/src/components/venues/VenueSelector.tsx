import { useLingui } from '@lingui/react'
import { getSportName, getVenueTypeName } from '~/lib/localizedNames'
import React, { useId, useRef, useState } from 'react'
import { Card, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Venue } from '../../types'
import { SPORTS } from '../../lib/constants'
import { Trans } from '@lingui/react/macro'
import { t, msg } from '@lingui/core/macro'
import { i18n } from '~/lib/i18n'
import {
  MapPin,
  ChevronDown,
  Plus,
  Search,
  Star,
  Users,
  Car,
  Wifi,
  Coffee,
  Droplets,
  ShoppingBag,
  Building,
  Check
} from 'lucide-react'
import { SportIcon } from '../sports/SportIcon'

interface VenueSelectorProps {
  venues: Venue[]
  selectedVenueId?: string
  onVenueSelect: (venueId: string) => void
  onAddVenue: () => void
  sportFilter?: string // Filter venues by sport
}

export const VenueSelector: React.FC<VenueSelectorProps> = ({
  venues,
  selectedVenueId,
  onVenueSelect,
  onAddVenue,
  sportFilter
}) => {
  useLingui()

  const [searchTerm, setSearchTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [showAllVenues, setShowAllVenues] = useState(false)
  const optionsId = useId()
  const trigger = useRef<HTMLButtonElement>(null)

  // Filter venues based on search term and sport
  const filteredVenues = venues.filter((venue) => {
    const matchesSearch =
      venue.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      venue.address.toLowerCase().includes(searchTerm.toLowerCase()) ||
      venue.city.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesSport = !sportFilter || venue.sports.includes(sportFilter)

    return matchesSearch && matchesSport
  })

  // Filter out selected venue from the list
  const venuesWithoutSelected = filteredVenues.filter(
    (venue) => venue.id !== selectedVenueId
  )

  // Show only top 3 venues initially, unless "show all" is clicked
  const displayedVenues = showAllVenues
    ? venuesWithoutSelected
    : venuesWithoutSelected.slice(0, 3)
  const selectedVenue = venues.find((v) => v.id === selectedVenueId)
  const searchLabel = i18n._(msg`Search venues by name or location...`)

  const selectVenue = (venueId: string) => {
    onVenueSelect(venueId)
    setOpen(false)
    setSearchTerm('')
    setShowAllVenues(false)
    trigger.current?.focus()
  }

  const getFacilityIcon = (facility: string) => {
    switch (facility) {
      case 'parking':
        return <Car size={14} />
      case 'wifi':
        return <Wifi size={14} />
      case 'cafe':
        return <Coffee size={14} />
      case 'showers':
        return <Droplets size={14} />
      case 'equipment_rental':
        return <ShoppingBag size={14} />
      case 'changing_rooms':
        return <Building size={14} />
      default:
        return <Users size={14} />
    }
  }

  const getFacilityLabel = (facility: string) => {
    switch (facility) {
      case 'parking':
        return i18n._(msg`Parking`)
      case 'wifi':
        return i18n._(msg`WiFi`)
      case 'cafe':
        return i18n._(msg`Café`)
      case 'showers':
        return i18n._(msg`Showers`)
      case 'equipment_rental':
        return i18n._(msg`Equipment`)
      case 'changing_rooms':
        return i18n._(msg`Changing Rooms`)
      default:
        return facility
    }
  }

  const getVenueTypeColor = (type: string) => {
    switch (type) {
      case 'indoor':
        return 'bg-blue-100 text-blue-800'
      case 'outdoor':
        return 'bg-green-100 text-green-800'
      case 'mixed':
        return 'bg-purple-100 text-purple-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="space-y-3">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? optionsId : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-gray-300 px-3 py-2 text-left hover:border-primary-400 focus-visible:outline-2 focus-visible:outline-primary-600"
      >
        <MapPin size={18} aria-hidden="true" className="shrink-0 text-primary-700" />
        {selectedVenue ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900">{selectedVenue.name}</span>
              <span className="block text-xs text-gray-600">{selectedVenue.address}, {selectedVenue.city}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-primary-700">
              {open ? <Trans>Close</Trans> : <Trans>Change</Trans>}
            </span>
          </>
        ) : (
          <>
            <span className="flex-1 text-gray-700"><Trans>Select a venue</Trans></span>
            <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180 text-gray-500' : 'text-gray-500'} />
          </>
        )}
      </button>

      {open && (
        <div id={optionsId} className="space-y-3 rounded-lg border border-gray-200 p-3">
          {sportFilter && (
            <p className="text-sm text-gray-600">
              <Trans>Showing venues that support</Trans>{' '}
              <strong>{getSportName(sportFilter)}</strong>
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
              />
              <input
                type="search"
                aria-label={searchLabel}
                placeholder={searchLabel}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault()
                }}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false)
                onAddVenue()
              }}
              className="flex-shrink-0"
            >
              <Plus size={16} className="mr-2" />
              <Trans>Add New Venue</Trans>
            </Button>
          </div>

          <div className="space-y-3">
            {displayedVenues.map((venue) => (
              <Card
                key={venue.id}
                className="relative hover:bg-gray-50 focus-within:ring-2 focus-within:ring-primary-500"
              >
                <button
                  type="button"
                  aria-label={venue.name}
                  onClick={() => selectVenue(venue.id)}
                  className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-none"
                />
                <CardContent className="p-4">
                  <div className="flex items-start space-x-4">
                    {/* Venue Image */}
                    {venue.photos[0] && (
                      <img
                        src={venue.photos[0]}
                        alt=""
                        className="size-16 shrink-0 rounded-lg object-cover"
                      />
                    )}

                    {/* Venue Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h3 className="font-semibold text-gray-900 truncate">
                              {venue.name}
                            </h3>
                            <Badge
                              variant="default"
                              size="sm"
                              className={getVenueTypeColor(venue.type)}
                            >
                              {getVenueTypeName(venue.type)}
                            </Badge>
                            {venue.isVerified && (
                              <Badge variant="success" size="sm">
                                <Check size={12} className="mr-1" />
                                <Trans>Verified</Trans>
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center text-sm text-gray-600 mb-2">
                            <MapPin size={14} className="mr-1 flex-shrink-0" />
                            <span className="truncate">
                              {venue.address}, {venue.city}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Sports and Rating */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          {venue.sports.slice(0, 3).map((sportId) => {
                            const sport = SPORTS.find((s) => s.id === sportId)
                            return sport ? (
                              <span
                                key={sportId}
                                className="text-lg"
                                title={getSportName(sport.id)}
                              >
                                <SportIcon sport={sport.id} size={18} />
                              </span>
                            ) : null
                          })}
                          {venue.sports.length > 3 && (
                            <span className="text-sm text-gray-500">
                              +{venue.sports.length - 3}
                            </span>
                          )}
                        </div>

                        {venue.rating && (
                          <div className="flex items-center text-sm text-gray-600">
                            <Star
                              size={14}
                              className="mr-1 text-yellow-500 fill-current"
                            />
                            {venue.rating}
                          </div>
                        )}
                      </div>

                      {/* Facilities */}
                      <div className="flex items-center space-x-3 text-xs text-gray-500">
                        {venue.facilities.slice(0, 4).map((facility) => (
                          <div
                            key={facility}
                            className="flex items-center space-x-1"
                          >
                            {getFacilityIcon(facility)}
                            <span>{getFacilityLabel(facility)}</span>
                          </div>
                        ))}
                        {venue.facilities.length > 4 && (
                          <span><Trans>+{venue.facilities.length - 4} more</Trans></span>
                        )}
                      </div>

                      {/* Price Range */}
                      {venue.priceRange && venue.priceRange.max > 0 && (
                        <div className="mt-2 text-sm text-gray-600">
                          €{venue.priceRange.min}
                          {venue.priceRange.min !== venue.priceRange.max &&
                            `-€${venue.priceRange.max}`}
                          <span className="text-gray-500"> <Trans>per hour</Trans></span>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* Show More/Less Button */}
            {venuesWithoutSelected.length > 3 && (
              <div className="text-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAllVenues(!showAllVenues)}
                  className="w-full sm:w-auto"
                >
                  {showAllVenues ? (
                    <Trans>Show Less</Trans>
                  ) : (
                    <Trans>Show All {venuesWithoutSelected.length} Venues</Trans>
                  )}
                </Button>
              </div>
            )}

            {/* No Results */}
            {filteredVenues.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <MapPin size={48} className="mx-auto mb-4 text-gray-400" />
                <h3 className="text-lg font-medium text-gray-700 mb-2">
                  <Trans>No venues found</Trans>
                </h3>
                <p className="text-sm text-gray-600 mb-4">
                  {(() => {
                    const sportName = sportFilter ? getSportName(sportFilter) : undefined;

                    if (searchTerm) {
                      if (sportName) {
                        return t(i18n)`No venues match "${searchTerm}" for ${sportName}`
                      } else {
                        return t(i18n)`No venues match "${searchTerm}"`
                      }
                    } else {
                      if (sportName) {
                        return t(i18n)`No venues available for ${sportName}`
                      } else {
                        return t(i18n)`No venues available`
                      }
                    }
                  })()}
                </p>
                <Button type="button" variant="primary" onClick={onAddVenue}>
                  <Plus size={16} className="mr-2" />
                  <Trans>Add the First Venue</Trans>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
