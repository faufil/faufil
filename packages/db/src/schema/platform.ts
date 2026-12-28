// Instance Manager plane: waitlist, platform roles, audit registers, Feedback,
// device registry/debug logs, and session tombstones (see `schema.ts` for the
// barrel this is re-exported through).

import {
	boolean,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import type { DeviceChannel } from '@faufil/domain'

import { users } from '../auth-schema'
import {
	devicePlatformEnum,
	feedbackAppEnum,
	feedbackKindEnum,
	feedbackPlatformEnum,
	feedbackStatusEnum,
	trackerKindEnum,
	waitlistIntentEnum,
} from './enums'
import { organizations } from './organization'
import { instanceStatsNavisColumns, instanceStatsServerColumns } from './server-metrics'

// navis-website's public waitlist form (POST /api/waitlist, unauthenticated) — not
// scoped to an Organization/Operation, standalone by design. No `updatedAt`/trigger:
// the only writes after insert are `provisionedAt` (the provisioning CLI below) and
// the one-way `waitlist` → `demo` promotion of `intent`, both stamped
// explicitly by the code that performs them.
export const waitlistSignups = pgTable('waitlist_signups', {
	id: uuid('id').primaryKey(),
	email: text('email').notNull().unique(),
	locale: text('locale').notNull(),
	// Which of the landing page's two buttons this came from. A demo request
	// is the strongest commercial signal the site produces and was previously
	// indistinguishable from a plain waitlist join. Nullable, no default: rows
	// predating this column came from a form that already offered both, so their
	// intent is unknown rather than `waitlist`. Every new row sets it.
	intent: waitlistIntentEnum('intent'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	// Set by the `provision:org --from-waitlist` CLI when this signup
	// has been turned into a real Organization, so a second run is refused (idempotent
	// provisioning) unless `--force`. Nullable: a plain waitlist entry not yet
	// provisioned has none.
	provisionedAt: timestamp('provisioned_at', { withTimezone: true }),
})

// Instance Manager:
// a platform-level role orthogonal to Organization Role and Operation Role:
// neither is derivable from the other, and there is deliberately no
// `role`/`isSuperAdmin` flag on `users`. Presence of a row here *is* the grant;
// a separate table (rather than a boolean column) keeps the audit trail — who
// granted it, when — first-class. `userId` is the primary
// key: a User either is an Instance Manager or is not, at most one row. The
// grant/revoke/list procedures and the management UI are out of scope here (→ A2);
// this table only provides the representation the `requireInstanceManager` guard
// reads. `grantedByUserId` is nullable with `set null` on granter deletion — a
// seeded/bootstrap Instance Manager has no granter, and deleting the granter's
// account must not cascade-revoke a grant they made.
export const instanceManagers = pgTable('instance_managers', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	grantedByUserId: text('granted_by_user_id').references(() => users.id, {
		onDelete: 'set null',
	}),
	grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
})

// User-scoped feature flags — a fourth axis beside Tier
// (paid), Politique d'Organisation (constrains) and roles
// (rights to act): a *disposition to see work in progress*, carried by the
// User. A plain Faufil table 1:1 to `users`, NOT `additionalFields` on
// `authMember` — that precedent needs Better Auth to create the row itself,
// which nothing does here. Named at the PLURAL of "flag": the second one
// must cost a column, not a table. No row means every flag reads `false`;
// existing Users are deliberately not backfilled one.
export const userFlags = pgTable('user_flags', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	experimental: boolean('experimental').notNull().default(false),
})

// Platform audit sink: the write path every
// sensitive Instance Manager action logs to (raw-frame drill-down, account
// moderation, IM grant/revoke). A dedicated table, NOT `logEntries`:
// that one is `operationId NOT NULL` and Operation-scoped and is swept
// by the position anonymization pipeline, whereas this is a
// platform-level accountability register with indefinite retention, exempt from
// anonymization (defensible under RGPD as a registre de reddition de comptes, cf.
// AIPD §4). Append-only and immutable in the same spirit as the Journal:
// there is deliberately no update/delete path anywhere.
//
// No foreign keys on `actorUserId`/`targetId` — deliberately, same reasoning as
// `logEntries.targetId` (in comms.ts): a cascade would delete the audit row when the
// actor's or target's account is hard-deleted (the default for every row), exactly
// backwards for a register whose whole value is surviving that deletion. The ids
// are captured as plain text at write time. `action` and `targetType` are an
// open, code-level set (plain text, grown by a new call-site constant, not a
// migration each time), same as `logEntries.code`/`targetType`.
export const instanceAuditLog = pgTable('instance_audit_log', {
	id: uuid('id').primaryKey(),
	actorUserId: text('actor_user_id').notNull(),
	action: text('action').notNull(),
	targetType: text('target_type'),
	targetId: text('target_id'),
	description: text('description').notNull(),
	// e.g. the consultation window of a raw-frame drill-down; free-form
	// per action code, hence untyped jsonb rather than a column per field.
	metadata: jsonb('metadata').$type<Record<string, unknown>>(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// A tester's bug/idea/other, addressed to us (the platform operator), persisted
// in-house as the system of record and hand-promoted to GitHub at triage. Lives on
// the Instance Manager plane, mirroring `instance_audit_log` above far more than
// anything Operation-scoped: submitted by any authenticated User
// (`feedback.submit`, `protectedProcedure`), readable only by Instance Managers
// (the inbox is ticket 2).
//
// The submitter / Operation / Organization ride along as DENORMALIZED, no-FK
// context columns (id + a `…Label` captured at submit time), same reasoning as
// `instance_audit_log`'s `actorUserId`/`targetId`: a cascade would delete the row
// when the referenced account/op/org is hard-deleted, exactly backwards
// for operator↔tester correspondence whose value is surviving that deletion
// (it sits outside the §2.7 anonymization pipeline).
//
// Deviation from `instance_audit_log`, which is append-only/immutable: this table
// is deliberately the one mutable register on the plane — an Instance Manager flips
// `status` and stamps `githubIssueNumber` at triage (the only write after insert).
export const feedback = pgTable('feedback', {
	id: uuid('id').primaryKey(),
	kind: feedbackKindEnum('kind').notNull(),
	body: text('body').notNull(),
	status: feedbackStatusEnum('status').notNull().default('new'),
	// Stamped when the operator promotes an item to a GitHub issue (triage, ticket 2).
	githubIssueNumber: integer('github_issue_number'),
	// Tier-1 auto-capture: where the submission came from.
	app: feedbackAppEnum('app').notNull(),
	// The submitter's OS (the "OS" axis of the structured device context).
	platform: feedbackPlatformEnum('platform').notNull(),
	// The submitter's tracker kind, DERIVED server-side in `feedback.submit` —
	// never client-sent. Nullable, no FK like the rest of this denormalized
	// table: `user` for a Field report, `null` for a PC one today (best-effort until
	// the "everything is a tracker" work gives a real per-submitter resolution).
	trackerKind: trackerKindEnum('tracker_kind'),
	// A real build identifier (git SHA at build time), not the `0.0.0` package version.
	appVersion: text('app_version').notNull(),
	// The OS version as a clean number (`14`, `17.5`) — not the old `"android 34"` form.
	osVersion: text('os_version'),
	// The hardware model (`Pixel 9a`), field-only; null on web (no reliable model).
	deviceModel: text('device_model'),
	// A persistent per-device identifier — native `getUniqueId()` on Field, a localStorage
	// UUID on web — so several reports from one tester/device can be grouped. RGPD:
	// stays inside Feedback's already-nominative, anonymization-exempt perimeter.
	deviceId: text('device_id'),
	// The raw `navigator.userAgent` (web only), a diagnostic fallback distinct from
	// `deviceModel`. Renamed from `device`. Null on Field.
	userAgent: text('user_agent'),
	// The screen/pathname the tester was on at submit time.
	route: text('route'),
	locale: text('locale').notNull(),
	// Denormalized, no-FK context (see header) — survives deletion of what it names.
	submitterUserId: text('submitter_user_id').notNull(),
	submitterLabel: text('submitter_label').notNull(),
	operationId: text('operation_id'),
	operationLabel: text('operation_label'),
	organizationId: text('organization_id'),
	organizationLabel: text('organization_label'),
	// Tier-2, field-only: the recent diagnostic log, attached by default
	// for `bug`, opt-out at submit. Null for command (no diagnostic log) or when the
	// tester declined.
	diagnosticLog: text('diagnostic_log'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Device registry: how to *reach* a User's
// devices for a push Notification. One row per (User, device); a User may register
// any number of devices. Written on app launch after the OS notification
// permission is granted (`device.register`/`refresh`), pruned on logout
// (`device.deregister`) or lazily when a transport reports the address dead
// (`pruneDeviceAddress`, APNs `410` / endpoint `404/410`).
//
// `address` is the whole routing identity — the UnifiedPush endpoint URL (Android)
// or the APNs token (iOS) — and is UNIQUE: the same physical channel maps to one
// row, so a device that re-registers (new session, re-granted permission) upserts
// rather than duplicating, and a channel handed to a different User moves rather
// than fanning out a push to a stale owner. There is deliberately no unique on
// `userId` (N devices) and no FK on `address` (it is an opaque external string).
//
// `channel` is an OPEN, code-level set (plain text, grown by a new provider
// constant — never a migration), same precedent as `logEntries.code`/`targetType`:
// `unifiedpush` and `apns` today, `meshtastic` slots in later without touching this
// table (a seam kept on purpose).
//
// This is **routing data, not nominative operational history**: it lives OUTSIDE
// the §2.7 GDPR retention/anonymization pipeline (that pipeline sweeps
// Operation-scoped position/journal history; a push address is neither), is never
// historized, and is hard-deleted on logout. `userId` cascades on account deletion
// for the same reason — a dead account's routing addresses are pure garbage. No
// `updatedAt`/trigger: `lastSeenAt` is the only mutable field and the app sets it
// explicitly on every register/refresh.
export const deviceRegistrations = pgTable(
	'device_registration',
	{
		id: uuid('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		platform: devicePlatformEnum('platform').notNull(),
		channel: text('channel').notNull().$type<DeviceChannel>(),
		address: text('address').notNull(),
		// What this device actually *is*, for Supervision terrain. Same shape and
		// nullability as `feedback`'s three columns, which is where these values already
		// travelled: the client computed them for a feedback submission and nowhere else,
		// so there was no durable per-Tracker record of them. Nullable and staying that
		// way — a User who has not relaunched since this shipped, or an App Terrain too
		// old to send them, is a legitimate "unknown", not an error.
		osVersion: text('os_version'),
		appVersion: text('app_version'),
		deviceModel: text('device_model'),
		// Whether the OS let this device pierce silent mode and sleep
		// (iOS Critical Alerts authorization, Android "Do Not Disturb" access). Declared by
		// the app on each register/refresh; false until it says otherwise, so a build that
		// predates this never receives a piercing notification it cannot render.
		criticalGranted: boolean('critical_granted').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [uniqueIndex('device_registration_address_unique').on(table.address)],
)

// Device debug-log ingestion: the server receptacle
// for App Terrain's always-on diagnostic log, uploaded
// automatically on foreground. A DEDICATED table, NOT `feedback`: an
// automatic, silent upload is not operator↔tester correspondence and would drown
// the human triage inbox. It copies feedback's *schema model*
// though — denormalized, NO foreign key — so a row survives hard-deletion of the
// account that produced it. Like `feedback` and `instance_audit_log`
// it lives on the Instance Manager plane (reads gated by `requireInstanceManager`),
// and it sits OUTSIDE the §2.7 anonymization pipeline — not by privilege
// but because a 30-day retention (enforced by `purgeExpiredDeviceDebugLogs`)
// never lets a row live long enough for anonymization to mean anything.
//
// `userId` is a plain no-FK text column paired with a `userLabel` snapshot, same
// reasoning as `feedback.submitterUserId`/`submitterLabel`. `fromSeq`/`toSeq` are the
// diagnostic-log sequence window this upload covers (inclusive), clock-
// independent, so the reader can tell a coverage gap from a quiet device. The
// OS context mirrors `device_registration`'s (android/ios only — the diagnostic log
// is field-only). The `log` payload is size-capped at the ingestion
// procedure (a readable refusal past the cap, never a silent truncation).
export const deviceDebugLogs = pgTable(
	'device_debug_log',
	{
		id: uuid('id').primaryKey(),
		userId: text('user_id').notNull(),
		userLabel: text('user_label').notNull(),
		platform: devicePlatformEnum('platform').notNull(),
		osVersion: text('os_version'),
		appVersion: text('app_version').notNull(),
		fromSeq: integer('from_seq').notNull(),
		toSeq: integer('to_seq').notNull(),
		log: text('log').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Serves both Instance Manager reads (filter by user, newest first) and the
	// retention purge (range-scan the leading `createdAt` across the whole table).
	(table) => [
		index('device_debug_log_user_created_idx').on(table.userId, table.createdAt),
		index('device_debug_log_created_idx').on(table.createdAt),
	],
)

// Révocation d'appareil — la "pierre tombale" d'une
// session tuée côté serveur. Better Auth (`sessions`, auth-schema.ts) ne connaît
// qu'une ligne vivante ou absente : révoquer exige un `DELETE` réel de la ligne
// (son propre `revokeSession` fait exactement ça), donc un simple `revokedAt` posé
// sur `sessions` ne survivrait pas à la révocation elle-même. Cette table dédiée,
// écrite dans la même transaction que la suppression, est ce que l'authentification
// consulte quand un jeton présenté ne correspond plus à aucune session vivante, pour
// répondre `SESSION_REVOKED` plutôt qu'un `401` anonyme (on distingue
// « je me reconnecte » de « je m'efface », et confondre les deux détruirait des
// relevés terrain à chaque expiration ordinaire).
//
// `token` reprend la valeur brute de `sessions.token` (pas de FK : la ligne source
// est justement celle qu'on vient de supprimer) et porte l'index qui permet ce
// lookup au coût d'un point-lookup, sur le chemin de toute requête authentifiée.
// `expiresAt` est une COPIE de l'expiration naturelle de la session au moment de la
// révocation — indispensable pour purger : une fois la ligne `sessions` disparue,
// c'est la seule trace de quand ce jeton serait de toute façon devenu inerte.
// Purgeable passé cette date plus une marge (`purgeExpiredSessionTombstones`,
// comme `purgeExpiredDeviceDebugLogs`) : au-delà, le jeton
// est mort par expiration naturelle et la pierre tombale n'a plus rien à apprendre.
export const sessionTombstones = pgTable(
	'session_tombstones',
	{
		id: uuid('id').primaryKey(),
		token: text('token').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('session_tombstones_token_unique').on(table.token),
		index('session_tombstones_expires_at_idx').on(table.expiresAt),
	],
)

// Registre d'audit d'Organisation — le "registre approprié" pour une action
// sensible d'un Admin d'Organisation sur un tiers (ici : révoquer la session d'un
// membre), quand `logEntries` (le Journal) ne convient pas : celui-ci est
// `operationId NOT NULL`, strictement scopé à une Opération, alors
// qu'une révocation est une action d'Organisation qui peut concerner un membre
// présent dans zéro, une, ou plusieurs Opérations. Même choix que
// `instance_audit_log` un cran plus haut (Instance Manager) ou dans comms.ts (Journal) :
// une table dédiée par plan plutôt qu'un `operationId` nullable qui affaiblirait la
// garantie du Journal pour tout le monde.
//
// Append-only comme `instance_audit_log`, mêmes raisons : pas de mise à jour, pas
// de suppression, une erreur se corrige par une nouvelle entrée. Pas de FK sur
// `actorUserId`/`targetUserId` — une entrée doit survivre à la suppression du
// compte de l'acteur ou de la cible, exactement l'inverse de ce qu'un
// cascade produirait. `action` est un ensemble ouvert au niveau code (comme
// `logEntries.code`), pas un enum : `SESSION_REVOKED` aujourd'hui, d'autres actions
// d'administration d'Organisation plus tard sans migration.
export const organizationAuditLog = pgTable(
	'organization_audit_log',
	{
		id: uuid('id').primaryKey(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		actorUserId: text('actor_user_id').notNull(),
		targetUserId: text('target_user_id'),
		action: text('action').notNull(),
		description: text('description').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('organization_audit_log_organization_id_idx').on(table.organizationId, table.createdAt),
	],
)

// Hourly instance-wide counter snapshot — the raw material the
// Vue d'ensemble's four tuiles derive their 30-day mini-courbes from.
// `captureInstanceStatsSnapshot` (packages/shared) writes one row per run of the
// `capture-instance-stats-snapshot` CronJob, freezing the exact same counters
// `getInstanceStats` computes on demand — one integer column per counter,
// not a jsonb blob, so a query can aggregate (e.g. daily MAX for the "Moyens frais"
// series) without unpacking anything. No nominative field, no FK, no retention: an
// aggregate count names no one (same carve-out as `instance_audit_log`'s
// own counters), so it sits outside the History anonymization pipeline like the rest
// of this plane, and is never purged.
export const instanceStatsSnapshots = pgTable(
	'instance_stats_snapshots',
	{
		id: uuid('id').primaryKey(),
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
		usersTotal: integer('users_total').notNull(),
		usersActive: integer('users_active').notNull(),
		organizationsTotal: integer('organizations_total').notNull(),
		organizationsFree: integer('organizations_free').notNull(),
		organizationsPaid: integer('organizations_paid').notNull(),
		operationsPreparing: integer('operations_preparing').notNull(),
		operationsActive: integer('operations_active').notNull(),
		operationsClosed: integer('operations_closed').notNull(),
		assetsTotal: integer('assets_total').notNull(),
		assetsFresh: integer('assets_fresh').notNull(),
		sessionsOpen: integer('sessions_open').notNull(),
		...instanceStatsServerColumns,
		...instanceStatsNavisColumns,
	},
	(table) => [index('instance_stats_snapshots_captured_at_idx').on(table.capturedAt)],
)
