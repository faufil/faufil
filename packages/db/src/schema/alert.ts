// Alerte — « quelqu'un a besoin qu'on s'occupe de lui » : un SOS
// de l'équipier, ou le silence que le serveur a constaté (Check-in manqué, perte de
// signal, batterie faible). Une table, quatre causes, un seul chemin.

import { sql } from 'drizzle-orm'
import {
	doublePrecision,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { assets } from './asset'
import { alertCauseEnum, alertCloseReasonEnum, alertStateEnum } from './enums'
import { operations } from './organization'
import { soloOutings } from './solo-outing'

export const alerts = pgTable(
	'alerts',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		// L'équipier concerné. SET NULL : l'Alerte reste dans le registre quand le
		// compte disparaît, comme `messages.authorId`.
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		cause: alertCauseEnum('cause').notNull(),
		state: alertStateEnum('state').notNull().default('open'),
		openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
		acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
		acknowledgedBy: text('acknowledged_by').references(() => users.id, { onDelete: 'set null' }),
		closedAt: timestamp('closed_at', { withTimezone: true }),
		// Null avec `closedAt` posé : fermeture par le serveur (nouvelles reçues, recharge).
		closedBy: text('closed_by').references(() => users.id, { onDelete: 'set null' }),
		closeReason: alertCloseReasonEnum('close_reason'),
		// Rempli par le ticket d'escalade (10 minutes sans prise en charge).
		escalatedAt: timestamp('escalated_at', { withTimezone: true }),
		// Dernière position connue du Moyen, copiée à l'ouverture : l'Alerte garde le
		// lieu où l'on a perdu la personne, même si le Moyen bouge ensuite. Nulle si
		// le Moyen n'avait jamais rapporté de position.
		lastLat: doublePrecision('last_lat'),
		lastLon: doublePrecision('last_lon'),
		lastCapturedAt: timestamp('last_captured_at', { withTimezone: true }),
		lastBatteryLevel: integer('last_battery_level'),
		// La Sortie en solo dont le silence a déclenché l'Alerte (null pour un SOS).
		soloOutingId: uuid('solo_outing_id').references(() => soloOutings.id, {
			onDelete: 'set null',
		}),
		// The SOS attempt, as the SMS link carries it (`smsSosAttemptKey`):
		// the queued SOS and the SMS confirmed by the Coordination meet on it.
		sosAttemptKey: text('sos_attempt_key'),
		relayedRecordId: uuid('relayed_record_id'), // The record that opened it, as `messages`
	},
	// Le registre de l'App PC lit « les Alertes de cette Opération, actives d'abord ».
	(table) => [
		index('alerts_operation_state_opened_idx').on(table.operationId, table.state, table.openedAt),
		// Un seul SOS actif par Moyen : rend `alert.raiseSos` idempotent même sous deux
		// appels simultanés (le second tombe sur cette contrainte et relit le premier).
		uniqueIndex('alerts_one_active_sos_per_asset_uidx')
			.on(table.assetId)
			.where(sql`cause = 'sos' AND state <> 'closed'`),
		// Une seule Alerte de doute active par Sortie en solo et par cause : l'évaluation
		// d'une minute est sans effet quand l'Alerte existe déjà.
		uniqueIndex('alerts_one_active_doubt_per_outing_uidx')
			.on(table.soloOutingId, table.cause)
			.where(sql`solo_outing_id IS NOT NULL AND state <> 'closed'`),
		// One Alerte per SOS attempt in an Operation, closed or not: the second arrival finds it.
		uniqueIndex('alerts_operation_sos_attempt_uidx').on(table.operationId, table.sosAttemptKey),
	],
)
