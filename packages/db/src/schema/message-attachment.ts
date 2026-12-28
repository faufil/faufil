// "Message attachments": one row per image or PDF joined to a Message.
// The row is the truth; the file on disk only follows it.

import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { assets } from './asset'
import { messages } from './comms'
import { messageTargetTypeEnum } from './enums'
import { operations, organizations, teams } from './organization'

export const messageAttachments = pgTable(
	'message_attachments',
	{
		// Chosen by the client, so a retried upload lands on the same row.
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// Null until `message.send` joins it.
		messageId: uuid('message_id').references(() => messages.id, { onDelete: 'cascade' }),
		uploaderId: text('uploader_id').references(() => users.id, { onDelete: 'set null' }),
		// The fil it was uploaded for, checked again when `message.send` joins it. Same
		// one-of-three convention as `messages`.
		targetType: messageTargetTypeEnum('target_type').notNull(),
		targetOrganizationId: uuid('target_organization_id').references(() => organizations.id, {
			onDelete: 'cascade',
		}),
		targetTeamId: uuid('target_team_id').references(() => teams.id, { onDelete: 'cascade' }),
		targetAssetId: uuid('target_asset_id').references(() => assets.id, { onDelete: 'cascade' }),
		// As stored: `image/webp` for every image, `application/pdf` for a document.
		mimeType: text('mime_type').notNull(),
		// Bytes written on disk, thumbnail included (the storage gauge sums this).
		size: integer('size').notNull(),
		// Display name, cleared on removal.
		name: text('name'),
		width: integer('width'),
		height: integer('height'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		removedAt: timestamp('removed_at', { withTimezone: true }),
	},
	(table) => [
		index('message_attachments_message_idx').on(table.messageId),
		index('message_attachments_operation_idx').on(table.operationId),
	],
)
