import { createServerFn } from '@tanstack/react-start'
import { Venue } from '../types'
import { getRequestDatabase } from './requestDatabase'
import { venueT } from '../../drizzle/schema'

export const getVenues = createServerFn({ method: 'GET' }).handler(async () => {
  const venuesFromDb = await getRequestDatabase().select().from(venueT)

  const venues = venuesFromDb.map((venue) => {
    return {
      id: venue.id,
      name: venue.name,
      address: venue.address || '',
      city: venue.city || '',
      country: venue.country || '',
      lat: venue.lat || 0,
      lng: venue.lng || 0,
      type: venue.type || 'outdoor',
      sports: venue.sports  || [],
      facilities: venue.facilities  || [],
      photos: venue.photos  || [],
      orientationPlan: venue.orientationPlan || undefined,
      description: venue.description || undefined,
      accessInstructions: venue.accessInstructions || undefined,
      openingHours: venue.openingHours
        ? (Array.isArray(venue.openingHours)
            ? (
                venue.openingHours as {
                  day: string
                  open: string
                  close: string
                }[]
              ).reduce((acc, item) => {
                acc[item.day] = { open: item.open, close: item.close }
                return acc
              }, {} as { [key: string]: { open: string; close: string } })
            : (venue.openingHours as Venue['openingHours'])) || undefined
        : undefined,
      price: venue.priceRangeMin || 0,
      currency: venue.priceRangeCurrency || 'CZK',
      contactInfo: {
        phone: venue.contactPhone || undefined,
        email: venue.contactEmail || undefined,
        website: venue.contactWebsite || undefined
      },
      rating: venue.rating || undefined,
      totalRatings: venue.totalRatings || undefined,
      createdBy: venue.createdBy || '',
      isVerified: venue.isVerified || false,
      createdAt: new Date(),
      updatedAt: new Date()
    } 
  })

  return venues
})
