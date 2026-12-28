// Organization/Operation domain: the ownership/membership skeleton every
// other module hangs off (see `schema.ts` for the barrel this feeds).

import { sql } from 'drizzle-orm'
import {
	boolean,
	check,
	doublePrecision,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import { authOrganizations, users } from '../auth-schema'
import {
	invitationStatusEnum,
	operationRoleEnum,
	operationStatusEnum,
	operationTypeEnum,
	organizationRoleEnum,
	organizationTierEnum,
} from './enums'

// Tier/tag, linked 1:1 to Better Auth's organization record.
export const organizations = pgTable('organizations', {
	id: uuid('id').primaryKey(),
	// Nullable + SET NULL: a deleted Organization that keeps History in shared
	// Operations loses its Better Auth record (members, invitations) but keeps this row.
	betterAuthOrganizationId: text('better_auth_organization_id')
		.unique()
		.references(() => authOrganizations.id, { onDelete: 'set null' }),
	name: text('name').notNull(),
	tag: text('tag').notNull().unique(),
	logoUrl: text('logo_url'),
	tier: organizationTierEnum('tier').notNull().default('FREE'),
	// The first Politique d'Organisation: the App
	// Terrain application lock's re-lock delay. `null` = no lock (default, every
	// existing Organization stays here after this additive migration), `0` =
	// immediate re-lock on backgrounding, `n` = delay in seconds. A flat nullable
	// column, one per policy: no `organization_settings` table, no
	// `jsonb`.
	appLockDelaySeconds: integer('app_lock_delay_seconds'),
	// The second Politique d'Organisation: the History
	// retention window before automatic anonymization. Unlike every other policy
	// on this table, `null` does NOT mean "disabled" — retention isn't optional,
	// only its length is ("6 mois par défaut"). `null` = the 180-day
	// default (DEFAULT_RETENTION_WINDOW_DAYS in @faufil/domain), `n` = n days.
	// Still a flat nullable column, one per policy; the deviation is in
	// what `null` means, not in the shape.
	retentionWindowDays: integer('retention_window_days'),
	// How long the Position estimée lasts on the map of the
	// Operations this Organization owns, in minutes. `null` = the default (60 and 180).
	// Bounds (ORS's defaults) checked by `updatePositionEstimatePolicyInputSchema`.
	estimateVehicleMinutes: integer('estimate_vehicle_minutes'),
	estimatePedestrianMinutes: integer('estimate_pedestrian_minutes'),
	// Set when the Organization is deleted but its History stays in shared
	// Operations (`deleteOrganization`). Such a row is read only as the name beside
	// a Moyen or a Message; every list, selector and `requireOrgRole` skips it.
	deletedAt: timestamp('deleted_at', { withTimezone: true }),
	// Set by an Instance Manager after an abuse report, on a `TRIAL` Organization.
	blockedAt: timestamp('blocked_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Owning Organization, participating Organizations (join table below), status,
// type — see CONTEXT.md's Operation entry for ownership transfer.
export const operations = pgTable('operations', {
	id: uuid('id').primaryKey(),
	name: text('name').notNull(),
	// SET NULL, not cascade/restrict: an owning Organization's hard-delete leaves
	// this null, which *is* the "read-only on global settings until a platform
	// admin reassigns" state; no separate isReadOnly flag needed.
	owningOrganizationId: uuid('owning_organization_id').references(() => organizations.id, {
		onDelete: 'set null',
	}),
	// Not-yet-accepted ownership transfer target — schema only in this
	// pass, no transfer procedure yet.
	pendingOwnerOrganizationId: uuid('pending_owner_organization_id').references(
		() => organizations.id,
		{ onDelete: 'set null' },
	),
	status: operationStatusEnum('status').notNull().default('PREPARING'),
	type: operationTypeEnum('type').notNull(),
	// Gates assignment.changeMine's self-service path (the switch itself, not an approval).
	selfServiceAssetChangeEnabled: boolean('self_service_asset_change_enabled')
		.notNull()
		.default(true),
	// Replaces the former `upstreamMessagingEnabled` (added in
	// migration 0067, that one dropped in 0068 with a hand-written backfill:
	// drizzle-kit generate needs a TTY to confirm a rename, so this went through
	// as a pure add-pass + drop-pass instead of an in-place rename). Same
	// meaning, renamed to say what it does post-unification: cuts the field's
	// write door, leaving the channel strictly descending.
	fieldRepliesEnabled: boolean('field_replies_enabled').notNull().default(true),
	// SOS offered to every crew member when the Operation allows it (on by default).
	sosEnabled: boolean('sos_enabled').notNull().default(true),
	// « Numéro pour les SMS de l'équipe » (E.164), its name, and « SMS entre
	// équipiers ». Read and written by the Operation's Admins only (`sms.teamSettings`).
	teammateSmsEnabled: boolean('teammate_sms_enabled').notNull().default(false),
	teamSmsNumber: text('team_sms_number'),
	teamSmsName: text('team_sms_name'),
	teamSmsEnabled: boolean('team_sms_enabled').notNull().default(false),
	// La Sortie en solo : désactivée par défaut, puis les défauts
	// copiés sur chaque Sortie au démarrage (intervalle de Check-in, délai de grâce,
	// perte de signal) et le seuil de batterie faible.
	soloOutingEnabled: boolean('solo_outing_enabled').notNull().default(false),
	soloCheckInIntervalMinutes: integer('solo_check_in_interval_minutes').notNull().default(60),
	soloGraceMinutes: integer('solo_grace_minutes').notNull().default(5),
	soloSignalLostMinutes: integer('solo_signal_lost_minutes').notNull().default(30),
	// L'immobilité : désactivée par défaut, puis le délai sans mouvement
	// copié sur chaque Sortie au démarrage.
	soloNoMovementEnabled: boolean('solo_no_movement_enabled').notNull().default(false),
	soloNoMovementMinutes: integer('solo_no_movement_minutes').notNull().default(15),
	batteryLowThresholdPercent: integer('battery_low_threshold_percent').notNull().default(20),
	// Gates poi.create's field (Membre+) self-service door,
	// alongside the existing unconditional Admin/Éditeur one.
	fieldPoiCreationEnabled: boolean('field_poi_creation_enabled').notNull().default(true),
	// Gates poiAssignment.assign's field (Membre+) self-service
	// door (assigning the caller's own current Asset to any active POI),
	// independent of the separate field-POI-creation toggle — not
	// restricted to POIs the caller created themselves.
	fieldPoiSelfAssignmentEnabled: boolean('field_poi_self_assignment_enabled')
		.notNull()
		.default(true),
	// Gates `tour.reorder` for the crew of a Moyen on its own Tournée.
	// Off by default: reordering is a PC gesture unless the Operation opts in.
	fieldTourReorderEnabled: boolean('field_tour_reorder_enabled').notNull().default(false),
	// The server moves a Moyen on to its next planned POI when it leaves the
	// POI it reached. Default false keeps older Operations as they were; `operation.create` sets true.
	tourAutoAdvanceEnabled: boolean('tour_auto_advance_enabled').notNull().default(false),
	// Radius (metres) of the exclusion circle drawn around each active
	// `dangerous` POI and fed to routing's `avoid_polygons`, so computed itineraries
	// steer clear of hazards. Per-Operation (unlike the in-code deviation thresholds),
	// editable by an Operation Admin/Éditeur from the same settings surface as the
	// toggles above. 0 disables it (no circle emitted).
	dangerousPoiAvoidanceRadiusMeters: integer('dangerous_poi_avoidance_radius_meters')
		.notNull()
		.default(10),
	// The declared Périmètre: a rectangle an Operation Admin poses
	// over the terrain this Operation covers, feeding the offline tile pack
	// and the OSM extract/ORS graph. Nullable, and always set/cleared as a
	// group of four (see updateOperationInputSchema/operationPerimeterSchema in
	// @faufil/domain) — an Operation has a Périmètre or it doesn't, never a
	// half-filled rectangle. Deliberately NOT recomputed from live Moyen/POI
	// positions like the Cadrage (`computeMapFraming`) is.
	perimeterWest: doublePrecision('perimeter_west'),
	perimeterSouth: doublePrecision('perimeter_south'),
	perimeterEast: doublePrecision('perimeter_east'),
	perimeterNorth: doublePrecision('perimeter_north'),
	// Stamped once, the first time `status` transitions to ACTIVE
	// (operation.update), never overwritten afterward. Null while still
	// PREPARING ("Non démarrée" in App Terrain's Operation picker) — the
	// "temps écoulé" App Terrain shows is elapsed-since-this, not
	// elapsed-since-createdAt (an Operation can sit in PREPARING a while
	// before it actually starts).
	activatedAt: timestamp('activated_at', { withTimezone: true }),
	// « fin prévue » : l'heure à laquelle l'Opération se clôt seule
	// (`sweepOperationsPastPlannedEnd`). Générique, pas propre à l'essai : `null`
	// = pas de fin prévue. Posée à l'ouverture (activatedAt + 24 h) pour une
	// Organisation `TRIAL` uniquement.
	plannedEndAt: timestamp('planned_end_at', { withTimezone: true }),
	// Stamped once, server-side, the first time `status`
	// transitions to CLOSED (`operation.update`), mirroring `activatedAt` above:
	// never moved by a later write that re-sends `status: 'CLOSED'`. Unlike
	// `activatedAt`, though, a reopen (status leaving CLOSED) resets it to null
	// — a reopen-then-reclose restamps it on the second closure instead of
	// anchoring the retention window to the first. This is the anchor the
	// retention sweep (`sweepExpiredOperationHistory`, @faufil/shared) adds the
	// owning Organization's `retentionWindowDays` to. Null while not yet CLOSED.
	closedAt: timestamp('closed_at', { withTimezone: true }),
	// Stamped by the retention sweep once it has anonymized this
	// Operation's History (positions/assignments/Journal `system` entries), never
	// before. Also reset to null on reopen (alongside `closedAt`, in the same
	// `operation.update` branch): otherwise an Operation that was ever
	// anonymized once would stay permanently exempt from the sweep even after a
	// reopen adds fresh nominative data and a reclose gives it a brand-new
	// `closedAt`. Not cleared by anything else — an already-anonymized Operation
	// that is never reopened stays out of scope for good (no retroaction).
	historyAnonymizedAt: timestamp('history_anonymized_at', { withTimezone: true }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Participating Organizations of an Operation (owning Organization included —
// inserted here too at Operation-creation time, so "every org in this operation"
// is one query).
export const operationOrganizations = pgTable(
	'operation_organizations',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('operation_organizations_operation_org_uidx').on(
			table.operationId,
			table.organizationId,
		),
	],
)

// Operation Role — independent of Organization Role, one row
// per (User, Operation). `organizationId` is the "reference organization" this
// role's Éditeur/Membre scope applies to (§2.3.2) — required by the application
// layer for EDITOR/MEMBER, left null for ADMIN/OBSERVER (e.g. an external
// reinforcement with no Organization membership at all, §2.3.1), not a DB
// constraint since the requirement depends on the `role` value.
export const operationMembers = pgTable(
	'operation_members',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		organizationId: uuid('organization_id').references(() => organizations.id, {
			onDelete: 'cascade',
		}),
		role: operationRoleEnum('role').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('operation_members_operation_user_uidx').on(table.operationId, table.userId),
	],
)

// Pending invitation to join an Operation with a given Operation Role
// (§2.3.3). An `operationMembers` row is only ever created on
// explicit acceptance — never here, even when `email` already matches an
// existing account (consent requirement). `id` doubles as the accept/decline
// link token (UUID v7: ample non-timestamp randomness for this,
// no separate opaque-token column). `organizationId` is the "reference
// organization" this invitation's Éditeur/Membre role would apply to
// (required by the application layer for those roles, irrelevant for
// Admin/Observateur) — `onDelete: 'set null'` mirrors
// `operations.owningOrganizationId`'s dissolved-org handling: the invitation
// survives, only its org reference is cleared. `attachToOrganization` is
// §2.3.3's "choix du rattachement organisationnel" — whether accepting also
// grants Organization membership (MEMBER) in `organizationId`.
export const operationInvitations = pgTable(
	'operation_invitations',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		email: text('email').notNull(),
		role: operationRoleEnum('role').notNull(),
		organizationId: uuid('organization_id').references(() => organizations.id, {
			onDelete: 'set null',
		}),
		attachToOrganization: boolean('attach_to_organization').notNull().default(false),
		status: invitationStatusEnum('status').notNull().default('PENDING'),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// `operationInvitation.list` (every workspace mount) filters on `operationId`
	// alone; see `poiTypes`' own index (in geo.ts) for the full story (unindexed FK + this
	// suite's own concurrency + the DB it runs against never being reset).
	(table) => [index('operation_invitations_operation_id_idx').on(table.operationId)],
)

// Reusable, revocable QR-code join link — alongside operationInvitations
// (single-use, targeted by email) and organizationInvitations (Organization-level).
// Kept as its own table rather than extending operationInvitations: the two have
// incompatible cardinalities (single-use/targeted vs. reusable/anonymous-until-opened).
// Scope is fixed at generation time — one (Operation, Organization, Operation Role)
// triple, same Éditeur-own-Organization / Admin-any-participating-Organization rule as
// operationInvitations — but `role` is capped **below ADMIN, always**, even for an Admin
// generator (see the hand-written CHECK constraint in this table's migration,
// same precedent as 0001's auth_members role/status checks and 0025's poi_assignments
// destination check) — a reusable, physically-shared link (e.g. a poster) has a wider
// exposure window than a targeted email, so Admin stays exclusively grantable through
// Operation Invitation. `id` doubles as the QR/URL token (UUID v7), same
// precedent as operationInvitations.id. No `expiresAt` — reusable and non-expiring by
// design; `revokedAt` is the only way to invalidate a link short of the Operation
// closing (checked against `operations.status` at join time, not mirrored into this
// row). `attachToOrganization` defaults to `true` here (unlike operationInvitations'
// `false`), the chosen default for this mechanism.
export const operationJoinLinks = pgTable(
	'operation_join_links',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		organizationId: uuid('organization_id').references(() => organizations.id, {
			onDelete: 'set null',
		}),
		role: operationRoleEnum('role').notNull(),
		attachToOrganization: boolean('attach_to_organization').notNull().default(true),
		revokedAt: timestamp('revoked_at', { withTimezone: true }),
		createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `operationInvitations` above, same fix.
	(table) => [index('operation_join_links_operation_id_idx').on(table.operationId)],
)

// The public read-only link for a demo Operation, alongside
// operationJoinLinks (reusable QR join, above) and operationInvitations
// (single-use, targeted by email): three entry doors, three cardinalities, three
// tables. Unlike a Join Link, opening this one never creates an account for the
// visitor — the generating Admin provisions ONE service account at `create` time,
// OBSERVER member of this single Operation, and every
// visitor sharing the link authenticates AS that account through the exchange
// route (`apps/api/src/operation-public-link-exchange.ts`). `id()` is minted
// the normal way, N rows per Operation — décision 3's "un lien par prospect" —
// each independently labelled/revocable/rotatable, with its own view telemetry.
//
// `operationType` is a **snapshot** of `operations.type`, copied once at insert
// time and never updated afterward (`operation.update` in
// packages/shared/src/routers/operation.ts never touches `type` post-creation —
// confirmed by reading it, `type` is written exactly once, at `operation.create`).
// It exists so the CHECK constraint below can enforce the "no
// plaintext secret off a TRAINING Operation" invariant **in the database**:
// Postgres CHECK cannot reference another table, and this codebase has no
// cross-table-constraint trigger precedent for this kind of guard (grepped
// `CREATE TRIGGER` across packages/db/migrations — none exist beyond the generic
// `set_updated_at()` timestamp trigger every table shares) — a single-table
// denormalized snapshot is the established pattern instead, same idiom as
// Message's `authorOrganizationId`.
//
// `secretHash`/`secret` mirror `trackers`' own two-column pattern (position.ts)
// for the same reason: `secretHash` (unique) is always the authentication path —
// the exchange route hashes the presented secret and resolves this row by that
// hash alone, it never has an id to look up by first, exactly why the column is
// `unique`. `secret`, in clear, is populated ONLY when `operationType` is
// TRAINING (enforced below), so an Admin can re-copy a prospect's link weeks
// later — safe precisely because a TRAINING Operation
// carries no real data, same reasoning `trackers.secret`'s own comment gives for
// a `fake` Tracker. `create` (packages/shared) only ever accepts a TRAINING
// Operation today, so `secret` is populated for every row `create` produces; it
// stays null for any row that isn't (a REAL one is not yet reachable
// through this router, but the CHECK holds regardless of how a row was written).
//
// ⚠️ The secret is NOT this row's `id`, unlike `operationJoinLinks` (whose id
// doubles as the QR/URL token): an id that is also a secret can never again be
// logged, cited in an error, or shown in an admin list, a permanent constraint
// on every future evolution of the row — so `id()` is
// minted the normal way and `secretHash`/`secret` are separate columns.
//
// `serviceUserId` is unique — one service account belongs to exactly one link,
// for its whole life (rotate replaces the secret in place but keeps the same
// carrier account, per décision 4's "régénérer, c'est faire tourner le secret
// sur place"); nothing in this codebase's identity-derivation chain
// (`resolveMessageIdentity`) expects one account to answer
// for two different Operations' worth of audience, so a link never reuses one.
export const operationPublicLinks = pgTable(
	'operation_public_links',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// Free-text prospect name (e.g. "Mairie de X"), purely administrative —
		// shown only to the generating Admin, never to the visitor.
		label: text('label').notNull(),
		secretHash: text('secret_hash').notNull().unique(),
		secret: text('secret'),
		serviceUserId: text('service_user_id')
			.notNull()
			.unique()
			.references(() => users.id, { onDelete: 'cascade' }),
		revokedAt: timestamp('revoked_at', { withTimezone: true }),
		viewCount: integer('view_count').notNull().default(0),
		lastViewedAt: timestamp('last_viewed_at', { withTimezone: true }),
		createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
		// Snapshot — see header comment. Never updated after insert.
		operationType: operationTypeEnum('operation_type').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		// Same unindexed-FK gap as `operationJoinLinks`/`operationInvitations`
		// above, same fix: `list` filters on `operationId` alone.
		index('operation_public_links_operation_id_idx').on(table.operationId),
		// /4 — the single-table CHECK the snapshot column exists
		// for: a plaintext secret can only ever sit on a TRAINING-snapshotted row.
		// Bare column names, not `${table.secret}` — see the note on
		// `positions_source_at_most_one` (position.ts) for why an
		// `ALTER TABLE ... ADD CONSTRAINT ... CHECK` rejects a table-qualified name.
		check(
			'operation_public_links_secret_training_only',
			sql`secret IS NULL OR operation_type = 'TRAINING'`,
		),
	],
)

// Pending invitation to join an Organization directly (not via an Operation)
// — same shell-account/consent pattern as operationInvitations, kept as its
// own Faufil-owned table rather than reusing Better Auth's `authInvitations`:
// `auth.api.acceptInvitation` only ever writes its built-in
// `role` column (left unused on purpose), never the
// `organizationRole`/`membershipStatus` additionalFields, so every accepted
// invite would silently land as the `organizationRole` column's default
// ('ADMIN') regardless of the invited role. `accept` below inserts into
// authMembers by hand instead, exactly like operationInvitationRouter.accept's
// attachToOrganization branch already does.
export const organizationInvitations = pgTable('organization_invitations', {
	id: uuid('id').primaryKey(),
	organizationId: uuid('organization_id')
		.notNull()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	email: text('email').notNull(),
	role: organizationRoleEnum('role').notNull(),
	status: invitationStatusEnum('status').notNull().default('PENDING'),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// A single-use, expiring token that creates a whole
// Organization (an invitation only adds a membership): the operator issues it from the Instance
// Manager admin panel, the tester opens it and fills in their own Organization
// name/tag/name/password, landing ADMIN of a brand-new Organization (never
// Instance Manager). Same "the id IS the authorization" precedent as
// operationJoinLinks (confidential uuid PK, no separate hashed token column),
// but — unlike that reusable link — `expiresAt` is mandatory (this creates an
// Organization, not a membership) and `usedAt` makes it single-use.
// `status` (pending/used/expired/revoked) is deliberately NOT a column: computed
// at read time from usedAt/revokedAt/expiresAt, see
// `resolveOrganizationProvisioningInviteStatus` in @faufil/domain.
export const organizationProvisioningInvites = pgTable('organization_provisioning_invites', {
	id: uuid('id').primaryKey(),
	// Lowercased at write time (create/accept) — the invite is bound to this exact
	// address, and the claim form displays it read-only rather than letting it change.
	email: text('email').notNull(),
	tier: organizationTierEnum('tier').notNull(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	usedAt: timestamp('used_at', { withTimezone: true }),
	revokedAt: timestamp('revoked_at', { withTimezone: true }),
	// Stamped alongside `usedAt` once consumption succeeds — what the invite
	// actually produced, for the admin panel's list.
	organizationId: uuid('organization_id').references(() => organizations.id, {
		onDelete: 'set null',
	}),
	createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Purely cosmetic grouping of Assets — no permissions of its
// own. Organization/Operation attachment fixed at creation, like Asset.
export const teams = pgTable(
	'teams',
	{
		id: uuid('id').primaryKey(),
		name: text('name').notNull(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		// Explicit catalog order, dense 0..n-1 within the Operation.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `poiTypes` (in geo.ts), same fix: `team.list` filters on
	// `operationId` alone, in the same workspace-mount query burst.
	(table) => [index('teams_operation_id_idx').on(table.operationId)],
)
