import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'

// A person's own phone number, optional, and whether she shares it with
// her teammates. A plain table 1:1 to `users`, like `user_flags`, so that no query reading
// `users` picks it up by accident: only the person herself (`account.phoneNumber`), the
// roster (`assignment.listMyOrganizationRoster`) and « Mes données » read it. No row means
// no number. Removing the number deletes the row, which also ends the sharing. Deleted with
// the account (cascade).
export const userPhoneNumbers = pgTable('user_phone_numbers', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	/** E.164, as `e164PhoneNumberSchema` accepts it. */
	phoneNumber: text('phone_number').notNull(),
	shared: boolean('shared').notNull().default(false),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
