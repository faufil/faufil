import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { alerts } from './alert'
import { assets } from './asset'
import { messages } from './comms'
import { operations } from './organization'

// A record (« fiche ») of an SMS link, deposited by the first phone with
// internet. One row per record the server accepted, keyed by its bytes, so the same record
// deposited twice, by the same phone or another, records nothing more. It keeps what the
// position, the Alerte and the message do not: « reçu par SMS », when the server got it, and
// whose phone deposited it (« via »). No coordinate and no text here: they live on the rows
// it points to. A refused record leaves no row.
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
		/** The record's own time: when the position was read, or the message written. */
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
		/** `current` moved the Moyen, `history` only entered its trail; null without position. */
		positionOutcome: text('position_outcome').$type<'current' | 'history'>(),
		alertId: uuid('alert_id').references(() => alerts.id, { onDelete: 'set null' }),
		messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
	},
	(table) => [
		uniqueIndex('sms_relayed_records_operation_hash_uidx').on(table.operationId, table.recordHash),
	],
)
