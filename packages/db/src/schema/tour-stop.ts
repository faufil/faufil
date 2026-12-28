import {
	boolean,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uuid,
} from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { assets } from './asset'
import { pointsOfInterest } from './geo'
import { operations } from './organization'

// A POI planifié: one POI waiting behind a Moyen's active Dépêche. The
// Tournée itself has no table (the active Dépêche is its head, the stops below are its
// tail, ordered by `rank`). A POI sits in a single Tournée (unique `poi_id`), and a Moyen
// never has two stops at the same rank.
export const tourStops = pgTable(
	'tour_stops',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		poiId: uuid('poi_id')
			.notNull()
			.references(() => pointsOfInterest.id, { onDelete: 'cascade' }),
		rank: integer('rank').notNull(),
		// A pinned stop stays with its Moyen through a Répartition.
		pinned: boolean('pinned').notNull().default(false),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null',
		}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		unique('tour_stops_poi_id_unique').on(table.poiId),
		unique('tour_stops_asset_id_rank_unique').on(table.assetId, table.rank),
		index('tour_stops_operation_id_idx').on(table.operationId),
	],
)
