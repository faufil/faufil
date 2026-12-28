// Mesures du téléphone : l'état du téléphone d'une personne pendant
// qu'elle est suivie, pour expliquer un point en retard ou manquant. Aucune coordonnée.
//
// `user_id` sans clé étrangère, comme `device_debug_log` : la suppression du compte efface
// ces lignes à la main (`account-deletion-writes.ts`), et l'export « Mes données » les
// liste dans `coverage.ts` sans que le schéma l'y oblige. Gardées 30 jours
// (`purgeExpiredPhoneMeasures`), hors anonymisation.
//
// `network`, `app_state`, `activity`, `event` et `exit_reason` sont du texte validé côté
// serveur : un nouveau type de réseau ne demande pas de migration.

import { sql } from 'drizzle-orm'
import {
	bigint,
	boolean,
	doublePrecision,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import { operations } from './organization'

export const phoneMeasures = pgTable(
	'phone_measures',
	{
		id: uuid('id').primaryKey(),
		userId: text('user_id').notNull(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// `position` : jointe par le SDK à une position acceptée. `phone` : écrite par l'app.
		source: text('source').$type<'position' | 'phone'>().notNull(),
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
		batteryLevel: integer('battery_level'),
		isCharging: boolean('is_charging'),
		network: text('network'),
		signal: integer('signal'),
		powerSaver: boolean('power_saver'),
		appState: text('app_state'),
		screenOn: boolean('screen_on'),
		soloOutingActive: boolean('solo_outing_active'),
		activity: text('activity'),
		activityConfidence: integer('activity_confidence'),
		isMoving: boolean('is_moving'),
		altitude: doublePrecision('altitude'),
		odometer: doublePrecision('odometer'),
		event: text('event'),
		exitReason: text('exit_reason'),
		// Temps depuis le démarrage du téléphone (sur iPhone, depuis la première mesure du
		// lancement), avec le sommeil et sans : leur écart grandit quand le téléphone dort.
		uptimeMs: bigint('uptime_ms', { mode: 'number' }),
		awakeUptimeMs: bigint('awake_uptime_ms', { mode: 'number' }),
		launchId: text('launch_id'),
		seq: integer('seq'),
		// Heure du serveur moins heure du téléphone à l'envoi du lot, en millisecondes.
		clockOffsetMs: bigint('clock_offset_ms', { mode: 'number' }),
		osVersion: text('os_version'),
		appVersion: text('app_version'),
	},
	(table) => [
		index('phone_measures_user_captured_idx').on(table.userId, table.capturedAt),
		index('phone_measures_received_idx').on(table.receivedAt),
		// Un lot renvoyé ne crée pas de doublon.
		uniqueIndex('phone_measures_position_unique')
			.on(table.userId, table.capturedAt)
			.where(sql`${table.source} = 'position'`),
		uniqueIndex('phone_measures_phone_unique')
			.on(table.userId, table.launchId, table.seq)
			.where(sql`${table.source} = 'phone'`),
	],
)
