// Connectors: what lets a family of third-party devices into Faufil (a Traccar
// server, a program sending the common format). Organization-scoped, several per
// Organization. Devices enrolled through one are `organization_trackers` rows carrying
// its `connector_id` (see `position.ts`).

import { sql } from 'drizzle-orm'
import { boolean, check, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { organizations } from './organization'

export const connectors = pgTable(
	'connectors',
	{
		id: uuid('id').primaryKey(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		// Plain text checked by the code catalog (`@faufil/domain` connectors),
		// not a Postgres enum, so adding a type needs no migration.
		type: text('type').notNull(),
		name: text('name').notNull(),
		// sha256 of the `fck_` key, never the key itself. Unique: `POST /v1/readings`
		// resolves the Connector by this hash alone. Nullable for the keyless types to come
		// (`gps`, `public`, `meshcore`).
		keyHash: text('key_hash').unique(),
		// Disabled refuses readings and keeps devices, links and history.
		enabled: boolean('enabled').notNull().default(true),
		lastReadingAt: timestamp('last_reading_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		// The types marked `onePerOrganization` in the catalog.
		uniqueIndex('connectors_one_per_organization_uidx')
			.on(table.organizationId, table.type)
			.where(sql`type IN ('meshcore')`),
	],
)

// A device that sends with a Connector's key without being enrolled. Its
// identifier, its name and when, never a position: it may be a passer-by's. Capped at
// 500 per Connector and purged 7 days after its last reading (`connector-detected-devices.ts`
// in @faufil/shared).
export const connectorDetectedDevices = pgTable(
	'connector_detected_devices',
	{
		id: uuid('id').primaryKey(),
		connectorId: uuid('connector_id')
			.notNull()
			.references(() => connectors.id, { onDelete: 'cascade' }),
		deviceId: text('device_id').notNull(),
		name: text('name'),
		firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
	},
	(table) => [
		uniqueIndex('connector_detected_devices_connector_device_uidx').on(
			table.connectorId,
			table.deviceId,
		),
		check('connector_detected_devices_seen_order', sql`first_seen_at <= last_seen_at`),
	],
)
