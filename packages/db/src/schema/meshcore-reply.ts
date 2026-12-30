import { sql } from 'drizzle-orm'
import {
	bigint,
	check,
	index,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { alerts } from './alert'
import { messages } from './comms'
import { operations } from './organization'

// A reply of the Coordination waiting to go by radio to a person without internet: « SOS
// reçu », « SOS pris en charge » or a message. One row per recipient, signed once with her key
// (`@faufil/meshcore` reply.ts) so every phone sends the same bytes. Offered to the phones with
// a beacon until she acknowledges it, has internet again, or `expiresAt`. Its text goes with
// its Message (cascade).
export const meshcoreReplies = pgTable(
	'meshcore_replies',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		recipientUserId: text('recipient_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		// The number the reply carries on 4 bytes.
		number: bigint('number', { mode: 'number' }).notNull(),
		kind: text('kind').$type<'sosReceived' | 'sosTakenInCharge' | 'message'>().notNull(),
		// The signed reply, base64url.
		bytes: text('bytes').notNull(),
		alertId: uuid('alert_id').references(() => alerts.id, { onDelete: 'cascade' }),
		messageId: uuid('message_id').references(() => messages.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		// Her signed acknowledgement reached the server: the author of a message sees « remis ».
		acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
	},
	(table) => [
		// One reply of each kind per Alerte or Message and per person.
		uniqueIndex('meshcore_replies_subject_uidx').on(
			table.kind,
			table.recipientUserId,
			sql`coalesce(alert_id, message_id)`,
		),
		uniqueIndex('meshcore_replies_number_uidx').on(table.operationId, table.number),
		index('meshcore_replies_pending_idx').on(table.operationId, table.expiresAt),
		check('meshcore_replies_subject', sql`(alert_id IS NULL) <> (message_id IS NULL)`),
	],
)
