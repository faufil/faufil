// Responsables d'alerte : les membres de l'Opération désignés pour
// être prévenus des Alertes, les prendre en charge et les lever. Le rôle exigé (Admin,
// Éditeur ou Membre, jamais Observateur) est vérifié à la désignation. Une personne qui
// quitte l'Opération n'est plus Responsable : les lectures joignent `operation_members`
// plutôt que de compter sur un nettoyage.

import { pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { operations } from './organization'

export const operationAlertResponders = pgTable(
	'operation_alert_responders',
	{
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
		// SET NULL : le compte de celui qui a désigné peut disparaître.
		addedBy: text('added_by').references(() => users.id, { onDelete: 'set null' }),
	},
	(table) => [primaryKey({ columns: [table.operationId, table.userId] })],
)
