// MeshCore beacons (balises radio reliées au téléphone): what the server keeps so a phone has
// everything before it leaves. The code that reads these tables is in
// `packages/shared/src/meshcore/`; frequencies and rhythms come from `@faufil/meshcore`.

import { sql } from 'drizzle-orm'
import {
	boolean,
	check,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { connectors } from './connector'
import { operations } from './organization'

// The settings of an Organization's `meshcore` Connector. No row: the defaults.
export const meshcoreConnectorSettings = pgTable(
	'meshcore_connector_settings',
	{
		connectorId: uuid('connector_id')
			.primaryKey()
			.references(() => connectors.id, { onDelete: 'cascade' }),
		// `WORLD_REGIONS` of @faufil/meshcore, Europe only for now.
		worldRegion: text('world_region').$type<'europe'>().notNull().default('europe'),
		// How often a phone without internet sends its position by radio.
		positionIntervalSeconds: integer('position_interval_seconds').notNull().default(300),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	() => [check('meshcore_connector_settings_interval_min', sql`position_interval_seconds >= 120`)],
)

// The Opération's network and private channel. The row may exist with the network chosen and
// no channel yet: the channel is created at the first need, once the owning Organization has
// its Connector enabled. The key is encrypted with the instance's data key and never leaves
// the server except in the mission context of a person assigned to the Opération.
export const operationMeshcoreChannels = pgTable(
	'operation_meshcore_channels',
	{
		operationId: uuid('operation_id')
			.primaryKey()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// `own` (« Entre nos balises ») or `public` (« Réseau public »).
		network: text('network').$type<'own' | 'public'>().notNull().default('own'),
		// The MeshCore region every packet carries on the public network.
		meshcoreRegion: text('meshcore_region').notNull().default('fr'),
		channelName: text('channel_name'),
		// `v1:<iv>:<tag>:<ciphertext>` in base64url (`secret-box.ts` in @faufil/shared).
		channelKeyEncrypted: text('channel_key_encrypted'),
		channelCreatedAt: timestamp('channel_created_at', { withTimezone: true }),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	() => [
		check('operation_meshcore_channels_network', sql`network IN ('own', 'public')`),
		check(
			'operation_meshcore_channels_key_with_name',
			sql`(channel_name IS NULL) = (channel_key_encrypted IS NULL)`,
		),
	],
)

// The beacon a phone says it is linked to. One per person and per phone: the phone replaces
// its row at each declaration, and deletes it when the beacon is removed. Deleted with the
// account (cascade) and exported in « Mes données ».
export const linkedBeacons = pgTable(
	'linked_beacons',
	{
		id: uuid('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		// The phone's own identifier, as the App Terrain reads it.
		phoneId: text('phone_id').notNull(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// A Connector type of the catalog: `meshcore`.
		type: text('type').notNull(),
		name: text('name').notNull(),
		model: text('model'),
		firmwareVersion: text('firmware_version'),
		// An estimate from the voltage, in steps of 10 %.
		batteryPercent: integer('battery_percent'),
		channelOk: boolean('channel_ok').notNull(),
		connected: boolean('connected').notNull(),
		// When the phone read this state.
		reportedAt: timestamp('reported_at', { withTimezone: true }).notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('linked_beacons_user_phone_uidx').on(table.userId, table.phoneId),
		index('linked_beacons_operation_idx').on(table.operationId),
		check(
			'linked_beacons_battery_range',
			sql`battery_percent IS NULL OR battery_percent BETWEEN 0 AND 100`,
		),
	],
)
