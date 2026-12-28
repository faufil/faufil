// Asset domain: the Moyen and its catalogs (see `schema.ts` for the barrel
// this is re-exported through).

import { sql } from 'drizzle-orm'
import {
	boolean,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import type { AssetStatusCode, IconName } from '@faufil/domain'

import { users } from '../auth-schema'
import { assetTypeProfileEnum } from './enums'
import { operations, organizations, teams } from './organization'

// Organization-scoped template (CONTEXT.md's
// Asset Type Template) — an Admin/Éditeur-maintained catalog, never referenced
// directly by an Asset. Copied wholesale into `assetTypes` at `operation.create`
// time; editing/deleting a template afterward never touches Operations it was
// already copied into (see CONTEXT.md's Asset Type entry).
export const assetTypeTemplates = pgTable('asset_type_templates', {
	id: uuid('id').primaryKey(),
	organizationId: uuid('organization_id')
		.notNull()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	profile: assetTypeProfileEnum('profile').notNull(),
	// lucide-react export name (e.g. "Truck") — validated against a curated
	// allow-list at the domain layer (@faufil/domain's iconNameSchema), not a DB
	// constraint.
	icon: text('icon').notNull().$type<IconName>(),
	// Explicit catalog order within the Organization, same shape as
	// `poiTypeTemplates.position` and part of the two-tier snapshot: copied
	// Template→Type at Operation creation, independent from then on.
	position: integer('position').notNull().default(0),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Organization-scoped Asset Status templates: the same
// template/copy tier assetTypeTemplates/poiTypeTemplates/zoneTypeTemplates
// already have, but constrained to the 5 lifecycle codes — rename and
// recolor only, never add or remove. Copied wholesale into an Operation's
// assetStatusDefinitions at operation.create (next ticket), independently
// editable from that point on. `label` is nullable: null means "not customized"
// (App Terrain translates via `assets.statusDefaults.<code>`), non-null is a
// verbatim override. The "exactly 5 rows per org, one per code" invariant is
// enforced in the application layer (no DB trigger by design, same as the
// reserved row), backed here by the unique (organization_id, code) constraint.
export const assetStatusTemplates = pgTable(
	'asset_status_templates',
	{
		id: uuid('id').primaryKey(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		code: text('code').notNull().$type<AssetStatusCode>(),
		label: text('label'),
		color: text('color').notNull(),
		isReserved: boolean('is_reserved').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('asset_status_templates_org_code_uidx').on(table.organizationId, table.code),
	],
)

// Per-Operation configurable Asset status list — not a pgEnum, since
// values are configurable per Operation. `isReserved` marks the seeded
// non-deletable "Hors service" value; deletion of a reserved row is refused
// at the application layer only (a DB trigger was deliberately rejected
// for this).
export const assetStatusDefinitions = pgTable(
	'asset_status_definitions',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// `label` is now a **nullable override**, mirroring
		// assetStatusTemplates above: null = "not customized" (App Terrain / the PC
		// resolve `assets.statusDefaults.<code>` per locale), non-null = a verbatim
		// label authoritative over the `code` translation. Copied as-is from the
		// owning Organization's template at operation.create (plain copy, like the
		// Type catalogs). Corrects the earlier bug where the `code` translation won
		// over a customized label.
		label: text('label'),
		color: text('color').notNull(),
		isReserved: boolean('is_reserved').notNull().default(false),
		// Stable identifier for one of the 5 seeded default statuses, surviving
		// translation independently of `label`. Null for any custom status created from
		// scratch — those have no default to translate against, so they always carry a
		// non-null `label` rendered verbatim (a null label only ever pairs with a code).
		code: text('code').$type<AssetStatusCode>(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `poiTypes` (in geo.ts), same fix: `assetStatus.list`
	// filters on `operationId` alone, in the same workspace-mount query burst.
	(table) => [index('asset_status_definitions_operation_id_idx').on(table.operationId)],
)

// Operation-scoped copy of an Organization's assetTypeTemplates, made at
// operation.create time, then independently
// editable/deletable from that point on, exactly like assetStatusDefinitions.
// This is the table `assets.assetTypeId` below actually references, never
// assetTypeTemplates directly.
export const assetTypes = pgTable(
	'asset_types',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		profile: assetTypeProfileEnum('profile').notNull(),
		icon: text('icon').notNull().$type<IconName>(),
		// The Operation's own copy of the catalog order, snapshotted at
		// creation and independent thereafter.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `poiTypes` (in geo.ts), same fix: `assetType.list`
	// filters on `operationId` alone, in the same workspace-mount query burst.
	(table) => [index('asset_types_operation_id_idx').on(table.operationId)],
)

// Directly and permanently attached to an Organization and an Operation
// — both immutable after creation, enforced at the application layer
// (no DB constraint prevents updating a foreign key column). Not reused across
// Operations — a new Asset row every time, no persistent inventory catalog.
export const assets = pgTable(
	'assets',
	{
		id: uuid('id').primaryKey(),
		name: text('name').notNull(),
		assetTypeId: uuid('asset_type_id')
			.notNull()
			.references(() => assetTypes.id),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		teamId: uuid('team_id').references(() => teams.id, { onDelete: 'set null' }),
		statusId: uuid('status_id')
			.notNull()
			.references(() => assetStatusDefinitions.id),
		// A Moyen auto-created for onboarding (dragging a User onto a Team
		// or the "sans équipe" zone spins up a personal Asset on the spot) rather than
		// provisioned deliberately. Drives the temporary-Moyen lifecycle. Default
		// false: every existing and explicitly-created Asset stays permanent.
		temporary: boolean('temporary').notNull().default(false),
		// A `temporary` Moyen the last User left is archived (not deleted) when
		// it already carries History, so the retention promise is never broken by a
		// cascade delete. Non-null = hidden from the Operation's active Moyen list but
		// its rows (positions/assignments/…) stay intact. Always null for permanent
		// Moyens and for temporary ones deleted outright (no History).
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		// Explicit catalog order, dense 0..n-1 within the Asset's own
		// périmètre: its Team if it has one, or the Operation's "sans équipe" bucket
		// (teamId null) otherwise — see reorderAssetsInputSchema in @faufil/domain.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `poiTypes` (in geo.ts), same fix: `asset.list` filters
	// on `operationId` alone, in the same workspace-mount query burst.
	(table) => [index('assets_operation_id_idx').on(table.operationId)],
)

// Timestamped User↔Asset association (CONTEXT.md's Assignment, §2.3.2) — a User is
// attached to 0 or 1 Asset at a time per Operation. "Only one active row per
// (operation, user)" is enforced at the application layer (end the existing one,
// then insert), not a DB constraint — same choice as the reserved-status
// deletion guard. `endedAt: null` means currently active.
export const assignments = pgTable(
	'assignments',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// Nullable + SET NULL, not cascade: deleting the User keeps the
		// assignment history (who crewed which Moyen, when) and only strips the name.
		// The active assignment is ended by `deleteMyAccount` before it gets here, so
		// what survives is closed history, not a dangling live crew slot.
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
		endedAt: timestamp('ended_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `poiTypes` (in geo.ts), same fix: `assignment.listActive`
	// filters on `operationId = ? AND ended_at IS NULL`, in the same workspace-mount
	// query burst — the composite matches that shape directly.
	// Widened to `(operation_id, user_id, ended_at)`: the exclusivity check
	// `WHERE operation_id = ? AND user_id = ? AND ended_at IS NULL` runs on nearly every
	// assignment write, and `listActive`'s `(operation_id, ended_at)` shape still resolves
	// from this index as an equality-bound prefix scan.
	(table) => [
		index('assignments_operation_id_user_id_ended_at_idx').on(
			table.operationId,
			table.userId,
			table.endedAt,
		),
		// One active Assignment per person; `subject-locks.ts` orders the writes.
		uniqueIndex('assignments_one_active_per_user_uidx')
			.on(table.operationId, table.userId)
			.where(sql`ended_at IS NULL`),
	],
)
