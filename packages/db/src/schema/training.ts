// Training Operations created through `/v1` by an Application.
//
// `training_operations` says which Application created which Operation, for whom: the
// training routes act on these rows only, and only for that person. `training_characters`
// marks a `user` as a Personnage, same model as `agents` (a row, never a flag on `user`).
// A Personnage lives in one Operation: deleting the Operation deletes the account, in
// `deleteOperation` (the row's cascade alone would leave the `user`).

import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { operations } from './organization'

export const trainingOperations = pgTable(
	'training_operations',
	{
		operationId: uuid('operation_id')
			.primaryKey()
			.references(() => operations.id, { onDelete: 'cascade' }),
		clientId: text('client_id').notNull(),
		createdByUserId: text('created_by_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('training_operations_creator_idx').on(table.createdByUserId, table.clientId)],
)

export const trainingCharacters = pgTable(
	'training_characters',
	{
		userId: text('user_id')
			.primaryKey()
			.references(() => users.id, { onDelete: 'cascade' }),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('training_characters_operation_idx').on(table.operationId)],
)
