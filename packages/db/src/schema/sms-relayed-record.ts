import { pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { alerts } from './alert'
import { assets } from './asset'
import { messages } from './comms'
import { operations } from './organization'

// A record (« fiche ») received by SMS or by beacon, deposited by the first phone with internet.
// One row per record the server accepted, keyed by its bytes, so the same record deposited twice,
// by any phone and by any path, records nothing more. It holds the Origine of what it wrote (the
// rows carry its id as `relayed_record_id`): the path, when the server got it, its author, and
// whose phone deposited it (« via »). No coordinate and no text here.
export const smsRelayedRecords = pgTable(
	'sms_relayed_records',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		/** Hex SHA-256 of the record's bytes, signature included. */
		recordHash: text('record_hash').notNull(),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		viaUserId: text('via_user_id').references(() => users.id, { onDelete: 'set null' }),
		authorUserId: text('author_user_id').references(() => users.id, { onDelete: 'set null' }),
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(), // The record's own time
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
		/** `current` moved the Moyen, `history` only entered its trail; null without position. */
		positionOutcome: text('position_outcome').$type<'current' | 'history'>(),
		statusOutcome: text('status_outcome').$type<'current' | 'history'>(), // As the position
		channel: text('channel').$type<'sms' | 'beacon'>().notNull().default('sms'),
		connectorType: text('connector_type'), // Beacon only, as `hops`: relays MeshCore counted
		hops: smallint('hops'),
		alertId: uuid('alert_id').references(() => alerts.id, { onDelete: 'set null' }),
		messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
	},
	(table) => [
		uniqueIndex('sms_relayed_records_operation_hash_uidx').on(table.operationId, table.recordHash),
	],
)
