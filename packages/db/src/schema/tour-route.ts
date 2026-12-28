import type { TourLeg } from '@faufil/domain'
import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { assets } from './asset'
import { operations } from './organization'

// The last computed itinerary of a Moyen's planned legs, one row per
// Moyen, overwritten: no history, unlike `poi_assignment_routes`. A table of its own
// because a Tournée has none and `tour_stops` rows are rewritten by every Répartition.
// `fingerprint` hashes what the legs were computed from; a mismatch means stale.
export const tourRoutes = pgTable('tour_routes', {
	assetId: uuid('asset_id')
		.primaryKey()
		.references(() => assets.id, { onDelete: 'cascade' }),
	operationId: uuid('operation_id')
		.notNull()
		.references(() => operations.id, { onDelete: 'cascade' }),
	fingerprint: text('fingerprint').notNull(),
	legs: jsonb('legs').$type<TourLeg[]>().notNull(),
	computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
})
