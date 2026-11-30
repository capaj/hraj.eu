import {
  sqliteTable,
  integer,
  text,
  real,
  index,
  uniqueIndex,
  AnySQLiteColumn
} from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { createId } from '@paralleldrive/cuid2'
export * from './auth-schema'
import { user } from './auth-schema'
import { SPORTS } from '../src/lib/constants'

export const organizerBlockT = sqliteTable(
  'organizer_block',
  {
    id: integer('id').primaryKey().notNull(),
    organizerId: text('organizer_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull()
  },
  (table) => [
    uniqueIndex('organizer_block_pair_idx').on(table.organizerId, table.userId),
    index('organizer_block_user_idx').on(table.userId)
  ]
)

export const userSkillT = sqliteTable(
  'user_skill',
  {
    id: integer('id').primaryKey().notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    sport: text('sport').notNull(),
    skillLevel: text('skill_level', {
      enum: ['beginner', 'intermediate', 'advanced']
    }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    userSportIdx: uniqueIndex('user_sport_idx').on(table.userId, table.sport)
  })
)

export const userSkillRelations = relations(userSkillT, ({ one }) => ({
  user: one(user, {
    fields: [userSkillT.userId],
    references: [user.id]
  })
}))

export const eventStatuses = [
  'open',
  'confirmed',
  'cancelled',
  'completed'
] as const

export const eventPaymentModes = ['free', 'manual', 'fio'] as const
export type EventPaymentMode = (typeof eventPaymentModes)[number]

export const eventT = sqliteTable(
  'event',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    sport: text('sport').notNull(),
    venueId: text('venue_id').references(() => venueT.id, {
      onDelete: 'set null'
    }),
    date: text('date').notNull(),
    startTime: text('start_time').notNull(),
    duration: integer('duration').notNull(),
    minParticipants: integer('min_participants').notNull(),
    idealParticipants: integer('ideal_participants'),
    maxParticipants: integer('max_participants').notNull(),
    reservedParticipants: integer('reserved_participants').notNull().default(0),
    /** time in minutes when the event is checked for minimum participants count and cancelled if not enough participants */
    cancellationDeadlineMinutes: integer(
      'cancellation_deadline_minutes'
    ).notNull(),
    price: real('price'),
    currency: text('currency').default('CZK').notNull(),
    paymentDetails: text('payment_details'),
    paymentMode: text('payment_mode', { enum: eventPaymentModes })
      .notNull()
      .default('manual'),
    requirePayment: integer('require_payment', { mode: 'boolean' })
      .notNull()
      .default(false),
    // Fixed at creation so joining/leaving never changes an issued payment request.
    pricePerPersonCents: integer('price_per_person_cents'),
    fioConnectionId: text('fio_connection_id').references(
      () => fioConnectionT.userId
    ),
    gameRules: text('game_rules'),
    isPublic: integer('is_public', { mode: 'boolean' }).default(true).notNull(),
    coreGroupId: text('core_group_id').references(() => coreGroupT.id, {
      onDelete: 'set null'
    }),
    /**
     * absolute timestamp when an event becomes visible to everyone.
     * while this is in the future, only members of `coreGroupId` can see the event.
     * it is computed from the configured early-access hours relative to now (creation/update time),
     * not relative to the event start datetime.
     */
    coreGroupExclusiveUntil: integer('core_group_exclusive_until', {
      mode: 'timestamp'
    }),
    organizerId: text('organizer_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    requiredSkillLevel: text('required_skill_level', {
      enum: ['beginner', 'intermediate', 'advanced']
    }),
    status: text('status', {
      enum: eventStatuses
    })
      .default('open')
      .notNull(),
    qrCodeImages: text('qr_code_images', { mode: 'json' }).$type<string[]>(),

    cancellationCheckRanAt: integer('cancellation_check_ran_at', {
      mode: 'timestamp'
    }),
    cancellationReason: text('cancellation_reason'),

    /**
     * this is set by a CRON job
     */
    confirmedAt: integer('confirmed_at', { mode: 'timestamp' }),

    // recurring event fields
    /** when set, the event is recurring every N days */
    recurringInDays: integer('recurring_in_days'),
    /**
     * series id is used to group recurring events together, it's always
     */
    seriesId: text('series_id')
      .$defaultFn(() => createId())
      .notNull(),
    ordinalInSeries: integer('ordinal_in_series').notNull().default(1),

    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    sportDateIdx: index('sport_date_idx').on(table.sport, table.date),
    organizerIdx: index('organizer_idx').on(table.organizerId),
    venueIdx: index('venue_idx').on(table.venueId),
    coreGroupIdx: index('core_group_idx').on(table.coreGroupId),
    seriesIdIdx: index('series_id_idx').on(table.seriesId)
  })
)

export const cityEventSubscriptionT = sqliteTable(
  'city_event_subscription',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    citySlug: text('city_slug').notNull(),
    cityName: text('city_name').notNull(),
    lastNotifiedEventCreatedAt: integer('last_notified_event_created_at', {
      mode: 'timestamp'
    }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    userCityUniqueIdx: uniqueIndex('city_event_subscription_user_city_idx').on(
      table.userId,
      table.citySlug
    ),
    citySlugIdx: index('city_event_subscription_city_slug_idx').on(
      table.citySlug
    )
  })
)

export const venueEventSubscriptionT = sqliteTable(
  'venue_event_subscription',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    venueId: text('venue_id')
      .notNull()
      .references(() => venueT.id, { onDelete: 'cascade' }),
    lastNotifiedEventCreatedAt: integer('last_notified_event_created_at', {
      mode: 'timestamp'
    }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    userVenueUniqueIdx: uniqueIndex(
      'venue_event_subscription_user_venue_idx'
    ).on(table.userId, table.venueId),
    venueIdIdx: index('venue_event_subscription_venue_id_idx').on(table.venueId)
  })
)

export const coreGroupT = sqliteTable(
  'core_group',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    name: text('name').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    createdByIdx: index('core_group_created_by_idx').on(table.createdBy),
    creatorNameIdx: uniqueIndex('core_group_creator_name_idx').on(
      table.createdBy,
      table.name
    )
  })
)

export const coreGroupMemberT = sqliteTable(
  'core_group_member',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    coreGroupId: text('core_group_id')
      .notNull()
      .references(() => coreGroupT.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull()
  },
  (table) => ({
    groupUserIdx: uniqueIndex('core_group_user_idx').on(
      table.coreGroupId,
      table.userId
    ),
    userIdx: index('core_group_member_user_idx').on(table.userId)
  })
)

export const eventCommentT = sqliteTable(
  'event_comment',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    eventId: text('event_id')
      .notNull()
      .references(() => eventT.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    notifiedAt: integer('notified_at', { mode: 'timestamp' })
  },
  (table) => ({
    eventIdIdx: index('event_comment_event_id_idx').on(table.eventId),
    userIdIdx: index('event_comment_user_id_idx').on(table.userId),
    notifiedAtIdx: index('event_comment_notified_at_idx').on(table.notifiedAt)
  })
)

export const eventCommentNotificationDeliveryT = sqliteTable(
  'event_comment_notification_delivery',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    commentId: text('comment_id')
      .notNull()
      .references(() => eventCommentT.id, { onDelete: 'cascade' }),
    recipientUserId: text('recipient_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    claimToken: text('claim_token').notNull(),
    claimedAt: integer('claimed_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    deliveredAt: integer('delivered_at', { mode: 'timestamp' })
  },
  (table) => ({
    commentRecipientUniqueIdx: uniqueIndex(
      'event_comment_notification_delivery_comment_recipient_idx'
    ).on(table.commentId, table.recipientUserId),
    recipientIdx: index('event_comment_notification_delivery_recipient_idx').on(
      table.recipientUserId
    )
  })
)

export const eventRelations = relations(eventT, ({ one, many }) => ({
  organizer: one(user, {
    fields: [eventT.organizerId],
    references: [user.id],
    relationName: 'organizer'
  }),
  venue: one(venueT, {
    fields: [eventT.venueId],
    references: [venueT.id]
  }),
  coreGroup: one(coreGroupT, {
    fields: [eventT.coreGroupId],
    references: [coreGroupT.id]
  }),
  participants: many(participantT),
  comments: many(eventCommentT)
}))

export const coreGroupRelations = relations(coreGroupT, ({ one, many }) => ({
  creator: one(user, {
    fields: [coreGroupT.createdBy],
    references: [user.id]
  }),
  members: many(coreGroupMemberT),
  events: many(eventT)
}))

export const coreGroupMemberRelations = relations(
  coreGroupMemberT,
  ({ one }) => ({
    coreGroup: one(coreGroupT, {
      fields: [coreGroupMemberT.coreGroupId],
      references: [coreGroupT.id]
    }),
    user: one(user, {
      fields: [coreGroupMemberT.userId],
      references: [user.id]
    })
  })
)

export const participantT = sqliteTable(
  'participant',
  {
    id: integer('id').primaryKey().notNull(),
    eventId: text('event_id')
      .notNull()
      .references(() => eventT.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    plusAttendees: text('plus_attendees', { mode: 'json' })
      .$type<Array<string | { name: string; userId?: string }>>()
      .notNull()
      .default(sql`'[]'`),
    status: text('status', {
      enum: [
        'confirmed',
        'pending_payment',
        'cancelled',
        'waitlisted',
        'invited',
        'declined'
      ]
    })
      .default('invited')
      .notNull(),
    confirmedParticipantOrdinal: integer(
      'confirmed_participant_ordinal'
    ).notNull(), // 1 based index. We multiply karma points by event participation count - this. The first user who confirms gets 100% of the karma points.
    paymentIntentRecordedAt: integer('payment_intent_recorded_at', {
      mode: 'timestamp'
    }),
    // users typically mark themselves as paid
    markedAsPaidAt: integer('marked_as_paid_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull()
  },
  (table) => ({
    eventUserIdx: uniqueIndex('event_user_idx').on(table.eventId, table.userId)
  })
)

export const participantRelations = relations(participantT, ({ one }) => ({
  event: one(eventT, {
    fields: [participantT.eventId],
    references: [eventT.id]
  }),
  user: one(user, {
    fields: [participantT.userId],
    references: [user.id]
  })
}))

// Kept outside the public user/auth schema: tokens never leave the server.
export const fioConnectionT = sqliteTable('fio_connection', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  encryptedToken: text('encrypted_token'),
  tokenFingerprint: text('token_fingerprint').unique(),
  iban: text('iban').notNull(),
  accountNumber: text('account_number').notNull(),
  currency: text('currency').notNull(),
  lastSyncedAt: integer('last_synced_at', { mode: 'timestamp' }),
  nextSyncAt: integer('next_sync_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`unixepoch()`),
  syncError: text('sync_error'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`unixepoch()`)
})

export const paymentRequestT = sqliteTable(
  'payment_request',
  {
    // AUTOINCREMENT prevents reuse, even after account/event deletion.
    id: integer('id').primaryKey({ autoIncrement: true }),
    participantId: integer('participant_id')
      .notNull()
      .references(() => participantT.id, { onDelete: 'cascade' }),
    connectionId: text('connection_id')
      .notNull()
      .references(() => fioConnectionT.userId),
    slot: integer('slot').notNull(), // 0 = player, 1/2 = their named guests
    playerName: text('player_name').notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull(),
    paidAt: integer('paid_at', { mode: 'timestamp' }),
    cancelledAt: integer('cancelled_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`unixepoch()`)
  },
  (table) => ({
    activeSlot: uniqueIndex('payment_request_active_slot')
      .on(table.participantId, table.slot)
      .where(sql`${table.cancelledAt} is null`),
    connectionIdx: index('payment_request_connection_idx').on(
      table.connectionId
    )
  })
)

// Only matching credits are retained; no balances or unrelated bank activity.
export const fioReceiptT = sqliteTable(
  'fio_receipt',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    iban: text('iban').notNull(),
    transactionId: text('transaction_id').notNull(),
    paymentRequestId: integer('payment_request_id')
      .notNull()
      .references(() => paymentRequestT.id, { onDelete: 'cascade' }),
    amountCents: integer('amount_cents').notNull(),
    bookedOn: text('booked_on').notNull()
  },
  (table) => ({
    transactionIdx: uniqueIndex('fio_receipt_transaction_idx').on(
      table.iban,
      table.transactionId
    ),
    requestIdx: index('fio_receipt_request_idx').on(table.paymentRequestId)
  })
)

export const venueT = sqliteTable(
  'venue',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    name: text('name').notNull(),
    address: text('address'),
    city: text('city'),
    country: text('country'),
    lat: real('lat'),
    lng: real('lng'),
    type: text('type', { enum: ['indoor', 'outdoor', 'mixed'] }),
    orientationPlan: text('orientation_plan'),
    photos: text('photos', { mode: 'json' }).$type<string[]>(),
    description: text('description'),
    accessInstructions: text('access_instructions'),
    openingHours: text('opening_hours', { mode: 'json' }).$type<
      {
        day: string
        open: string
        close: string
      }[]
    >(),
    priceRangeMin: real('price_range_min'),
    priceRangeMax: real('price_range_max'),
    priceRangeCurrency: text('price_range_currency'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    contactWebsite: text('contact_website'),
    rating: real('rating'),
    totalRatings: integer('total_ratings'),
    /**
     * references the user who created the venue
     */
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null'
    }),
    facilities: text('facilities', { mode: 'json' }).$type<
      Array<
        | 'parking'
        | 'restrooms'
        | 'food'
        | 'lounge'
        | 'wifi'
        | 'locker_room'
        | 'shower'
        | 'dressing_room'
      >
    >(),
    sports: text('sports', { mode: 'json' }).$type<
      Array<(typeof SPORTS)[number]['id']>
    >(),
    isVerified: integer('is_verified', { mode: 'boolean' })
      .default(false)
      .notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => ({
    cityIdx: index('city_idx').on(table.city)
  })
)

export const venueRelations = relations(venueT, ({ one, many }) => ({
  creator: one(user, {
    fields: [venueT.createdBy],
    references: [user.id]
  })
}))

export const notificationT = sqliteTable(
  'notification',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type', {
      enum: [
        'event_invited',
        'event_confirmed',
        'event_cancelled',
        'karma_received',
        'event_reminder',
        'payment_received',
        'moved_from_waitlist'
      ]
    }).notNull(),
    title: text('title'),
    message: text('message'),
    eventId: text('event_id').references(() => eventT.id, {
      onDelete: 'cascade'
    }),
    fromUserId: text('from_user_id').references(() => user.id, {
      onDelete: 'cascade'
    }),
    isRead: integer('is_read', { mode: 'boolean' }).default(false).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull()
  },
  (table) => ({
    userIdx: index('user_idx').on(table.userId)
  })
)

export const notificationRelations = relations(notificationT, ({ one }) => ({
  user: one(user, {
    fields: [notificationT.userId],
    references: [user.id]
  }),
  event: one(eventT, {
    fields: [notificationT.eventId],
    references: [eventT.id]
  }),
  fromUser: one(user, {
    fields: [notificationT.fromUserId],
    references: [user.id]
  })
}))

// User relations that reference the other tables
export const userRelations = relations(user, ({ many }) => ({
  skills: many(userSkillT),
  organizedEvents: many(eventT, { relationName: 'organizer' }),
  participatedEvents: many(participantT),
  createdVenues: many(venueT),
  notifications: many(notificationT),
  eventComments: many(eventCommentT)
}))

export const eventCommentRelations = relations(eventCommentT, ({ one }) => ({
  event: one(eventT, {
    fields: [eventCommentT.eventId],
    references: [eventT.id]
  }),
  user: one(user, {
    fields: [eventCommentT.userId],
    references: [user.id]
  })
}))

export const eventCommentNotificationDeliveryRelations = relations(
  eventCommentNotificationDeliveryT,
  ({ one }) => ({
    comment: one(eventCommentT, {
      fields: [eventCommentNotificationDeliveryT.commentId],
      references: [eventCommentT.id]
    }),
    recipient: one(user, {
      fields: [eventCommentNotificationDeliveryT.recipientUserId],
      references: [user.id]
    })
  })
)

export const eventFeedbackT = sqliteTable(
  'event_feedback',
  {
    id: text('id')
      .$defaultFn(() => createId())
      .primaryKey()
      .notNull(),
    eventId: text('event_id')
      .notNull()
      .references(() => eventT.id, { onDelete: 'cascade' }),
    fromUserId: text('from_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    toUserId: text('to_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    rating: integer('rating'),
    comment: text('comment'),
    noShow: integer('no_show', { mode: 'boolean' }).default(false).notNull(),
    badBehavior: integer('bad_behavior', { mode: 'boolean' })
      .default(false)
      .notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .default(sql`unixepoch()`)
      .notNull()
  },
  (table) => ({
    eventFromToIdx: uniqueIndex('event_feedback_from_to_idx').on(
      table.eventId,
      table.fromUserId,
      table.toUserId
    )
  })
)

export const eventFeedbackRelations = relations(eventFeedbackT, ({ one }) => ({
  event: one(eventT, {
    fields: [eventFeedbackT.eventId],
    references: [eventT.id]
  }),
  fromUser: one(user, {
    fields: [eventFeedbackT.fromUserId],
    references: [user.id]
  }),
  toUser: one(user, {
    fields: [eventFeedbackT.toUserId],
    references: [user.id]
  })
}))
