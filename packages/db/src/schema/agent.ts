// Agents. One row marks a `user` as a non-human account, same model as
// `instance_managers`: a row, never a flag on `user`.

import { pgTable, text, timestamp } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'

export const agents = pgTable('agents', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	disabledAt: timestamp('disabled_at', { withTimezone: true }),
})
