// Lot d'import: the provenance of a GeoJSON/KML import,
// nothing else. Deliberately NOT a generic folder/grouping concept — a POI/Zone
// created by hand carries `importBatchId: null` (see geo.ts's own columns), no
// default group to understand before the first import. Deleting one archives,
// instead of deleting, a member POI still referenced by a dispatch.

import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { importFormatEnum } from './enums'
import { operations, organizations } from './organization'

export const importBatches = pgTable('import_batches', {
	id: uuid('id').primaryKey(),
	operationId: uuid('operation_id')
		.notNull()
		.references(() => operations.id, { onDelete: 'cascade' }),
	// The author's own Organization at import time — not
	// necessarily the Operation's owning Organization in a multi-organization
	// Operation. Plain snapshot, no cascade-relevant meaning beyond display.
	organizationId: uuid('organization_id')
		.notNull()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	sourceFilename: text('source_filename').notNull(),
	format: importFormatEnum('format').notNull(),
	// Precedent — SET NULL, not NO ACTION: deleting the importing
	// User must not be blocked by, nor destroy, the batch they created.
	createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	// shared/in-base, distinct from the per-device "masqué"
	// preference (never persisted server-side, see map-layer-preferences.ts's
	// precedent). A non-null value hides every POI/Zone of this batch from
	// `poi.list`/`zone.list` for every viewer, reversibly.
	archivedAt: timestamp('archived_at', { withTimezone: true }),
})
