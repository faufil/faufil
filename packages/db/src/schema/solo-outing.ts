// Sortie en solo : l'échéance que le serveur tient pour un
// équipier seul. Le serveur évalue ces lignes une fois par minute ; le silence à
// l'échéance déclenche une Alerte (table `alerts`).

import { sql } from 'drizzle-orm'
import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { assets } from './asset'
import { operations } from './organization'

export const soloOutings = pgTable(
	'solo_outings',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		// SET NULL : la Sortie reste dans le registre quand le compte disparaît.
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
		startedBy: text('started_by').references(() => users.id, { onDelete: 'set null' }),
		plannedEndAt: timestamp('planned_end_at', { withTimezone: true }).notNull(),
		// Copiés de l'Opération au démarrage, modifiables à ce moment-là.
		checkInIntervalMinutes: integer('check_in_interval_minutes').notNull(),
		graceMinutes: integer('grace_minutes').notNull(),
		signalLostMinutes: integer('signal_lost_minutes').notNull(),
		nextCheckInDueAt: timestamp('next_check_in_due_at', { withTimezone: true }).notNull(),
		// « Pas de réseau pendant 2 h » : l'échéance de Check-in et la perte de signal
		// ne tombent pas avant.
		noNetworkUntil: timestamp('no_network_until', { withTimezone: true }),
		lastCheckInAt: timestamp('last_check_in_at', { withTimezone: true }),
		// L'immobilité. Null : la Sortie n'est pas surveillée (détection
		// désactivée sur l'Opération, ou refusée au démarrage).
		noMovementMinutes: integer('no_movement_minutes'),
		// Depuis quand le téléphone dit ne plus bouger, à l'heure du serveur. Null : il bouge,
		// ou n'a encore rien dit.
		stillSince: timestamp('still_since', { withTimezone: true }),
		// Le dernier signal de mouvement traité : un signal plus ancien ne change rien.
		lastMotionSignalAt: timestamp('last_motion_signal_at', { withTimezone: true }),
		endedAt: timestamp('ended_at', { withTimezone: true }),
		endedBy: text('ended_by').references(() => users.id, { onDelete: 'set null' }),
	},
	(table) => [
		index('solo_outings_operation_idx').on(table.operationId),
		// Au plus une Sortie active par Utilisateur (et par Moyen) : rend `start` sûr
		// sous deux appels simultanés.
		uniqueIndex('solo_outings_one_active_per_user_uidx')
			.on(table.userId)
			.where(sql`ended_at IS NULL`),
		uniqueIndex('solo_outings_one_active_per_asset_uidx')
			.on(table.assetId)
			.where(sql`ended_at IS NULL`),
	],
)

// Un Check-in fait hors réseau arrive en retard par l'outbox, et un client qui n'a pas
// reçu la réponse le renvoie : l'identifiant client rend `checkIn` idempotent.
export const soloOutingCheckIns = pgTable(
	'solo_outing_check_ins',
	{
		soloOutingId: uuid('solo_outing_id')
			.notNull()
			.references(() => soloOutings.id, { onDelete: 'cascade' }),
		clientId: text('client_id').notNull(),
		// Horodatage du client (le moment où l'équipier a répondu), informatif.
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [uniqueIndex('solo_outing_check_ins_uidx').on(table.soloOutingId, table.clientId)],
)

// Les signaux de mouvement déjà reçus : un signal rejoué par l'outbox, même après
// un autre, ne compte qu'une fois.
export const soloOutingMotionSignals = pgTable(
	'solo_outing_motion_signals',
	{
		soloOutingId: uuid('solo_outing_id')
			.notNull()
			.references(() => soloOutings.id, { onDelete: 'cascade' }),
		clientId: text('client_id').notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('solo_outing_motion_signals_uidx').on(table.soloOutingId, table.clientId),
	],
)
