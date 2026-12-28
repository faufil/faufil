// POI/Zone/POI-Assignment domain: map annotations and dispatch (see
// `schema.ts` for the barrel this is re-exported through).

import { sql } from 'drizzle-orm'
import {
	boolean,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core'

import type { IconName, RouteGeometry, RouteStep, ZoneGeometry } from '@faufil/domain'

import { users } from '../auth-schema'
import { assets } from './asset'
import {
	assetTypeProfileEnum,
	routeStatusEnum,
	zoneKindEnum,
	zoneStatusEnum,
	zoneStrokeStyleEnum,
} from './enums'
import { importBatches } from './import-batch'
import { operations, organizations } from './organization'

// Same template/copy relationship as assetTypeTemplates (in asset.ts), for POI
// (name + icon + color, no routing profile).
export const poiTypeTemplates = pgTable('poi_type_templates', {
	id: uuid('id').primaryKey(),
	organizationId: uuid('organization_id')
		.notNull()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	icon: text('icon').notNull().$type<IconName>(),
	color: text('color').notNull(),
	// Default `dangerous` seeded onto each POI of this Type at
	// placement (overridable per POI). Copied Template→Type at Operation creation
	// like every other field.
	dangerous: boolean('dangerous').notNull().default(false),
	// Explicit catalog order within the Organization. An integer
	// column, renumbered 0..n-1 on every reorder, rather than a fractional index:
	// these catalogs hold a handful of rows, edited rarely and by one administrator
	// at a time, so a full renumber is trivial and atomic at this scale. Part of the
	// two-tier snapshot — copied Template→Type at Operation creation like any other
	// field, then independent (CONTEXT.md, "Type inheritance").
	position: integer('position').notNull().default(0),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Same template/copy relationship as assetTypeTemplates (in asset.ts) /
// poiTypeTemplates above, applied to Zone (§5.3) — border
// color/style/width + optional fill color, no icon (a Zone is a polygon, not
// a point). Preliminary to the actual Zone-drawing ticket, which
// references `zoneTypeId`.
export const zoneTypeTemplates = pgTable('zone_type_templates', {
	id: uuid('id').primaryKey(),
	organizationId: uuid('organization_id')
		.notNull()
		.references(() => organizations.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	strokeColor: text('stroke_color').notNull(),
	strokeStyle: zoneStrokeStyleEnum('stroke_style').notNull().default('solid'),
	strokeWidth: integer('stroke_width').notNull().default(2),
	// Nullable, not a hex sentinel — no fill means a transparent interior.
	fillColor: text('fill_color'),
	// Default kind (interdite/information) seeded onto each Zone of
	// this Type at drawing time (overridable per Zone). Copied Template→Type at
	// Operation creation like every other field.
	defaultKind: zoneKindEnum('default_kind').notNull().default('information'),
	// Explicit catalog order within the Organization, same shape as
	// the POI and Moyen catalogs, and part of the two-tier snapshot:
	// copied Template→Type at Operation creation, independent from then on.
	position: integer('position').notNull().default(0),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Operation-scoped copy of an Organization's poiTypeTemplates — same
// template/copy relationship as assetTypes (in asset.ts), applied to POI
// (name + icon + color, no routing profile). A semantic category ("Poste de
// secours", "Zone dangereuse"), unrelated to the Zone entity below.
export const poiTypes = pgTable(
	'poi_types',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		icon: text('icon').notNull().$type<IconName>(),
		color: text('color').notNull(),
		// Operation copy of the Template's `dangerous` default; seeds each
		// new POI of this Type at placement (overridable per POI).
		dangerous: boolean('dangerous').notNull().default(false),
		// The Operation's own copy of the catalog order, snapshotted from
		// the Template at creation and independent from then on: reordering the
		// Organization's catalog never touches an Operation already created.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// `poiType.list` (every workspace mount) filters on `operationId` alone; a FK
	// column is NOT indexed automatically in Postgres/Drizzle. Confirmed by EXPLAIN
	// ANALYZE against this table grown to real e2e-suite size (~31k rows from repeated
	// local runs — the suite isn't wired into CI yet, so nothing ever resets
	// it): a plain `WHERE operation_id = $1` was a ~23ms sequential scan, and under this
	// suite's own 7-worker concurrency that was enough — compounded across every other
	// Operation-scoped table sharing this same unindexed-FK gap — to occasionally push
	// the "Point" creation button (gated on this query resolving) past even a generous
	// 45s wait. This was the actual tail of the flake investigation on this ticket, not
	// a client-side or connection-pool cause (both already ruled out in the issue's own
	// history).
	(table) => [index('poi_types_operation_id_idx').on(table.operationId)],
)

// Operation-scoped copy of an Organization's zoneTypeTemplates — same
// template/copy relationship as assetTypes (in asset.ts) / poiTypes above.
// This is the table a Zone's `zoneTypeId` will actually
// reference, never zoneTypeTemplates directly.
export const zoneTypes = pgTable(
	'zone_types',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		strokeColor: text('stroke_color').notNull(),
		strokeStyle: zoneStrokeStyleEnum('stroke_style').notNull().default('solid'),
		strokeWidth: integer('stroke_width').notNull().default(2),
		fillColor: text('fill_color'),
		// Operation copy of the Template's default kind; seeds each new
		// Zone of this Type at drawing time (overridable per Zone).
		defaultKind: zoneKindEnum('default_kind').notNull().default('information'),
		// The Operation's own copy of the catalog order, snapshotted at
		// creation and independent thereafter.
		position: integer('position').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// The unindexed-FK gap and fix of `poiTypes` above: `zoneType.list`
	// filters on `operationId` alone, in the same workspace-mount query burst.
	(table) => [index('zone_types_operation_id_idx').on(table.operationId)],
)

// Point d'intérêt (§2.6/§5, workspace's "Points d'intérêt" tab) — strictly
// point-only (the old point/ligne/zone geometry kind is gone: Zone
// is now its own entity below, never a POI shape).
export const pointsOfInterest = pgTable(
	'points_of_interest',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		poiTypeId: uuid('poi_type_id')
			.notNull()
			.references(() => poiTypes.id),
		// Nullable at the column level for schema stability across the old
		// point/ligne/zone geometry kind removal — left as-is rather than adding a
		// separate NOT NULL migration out of this ticket's scope.
		lat: doublePrecision('lat'),
		lon: doublePrecision('lon'),
		// A readable address, computed server-side by reverse-geocoding
		// `lat`/`lon` (never client-written, never hand-edited). Nullable with a single
		// meaning: no address — geocoder unavailable, or a spot that genuinely has none
		// (a col, a clearing, a point at sea); the two aren't distinguished. Computed off
		// the critical path at `poi.create` and recomputed at `poi.update` whenever
		// `lat`/`lon` change — see `poi-geocoding.ts`'s `computeAndStoreReverseGeocode`.
		address: text('address'),
		dangerous: boolean('dangerous').notNull().default(false),
		// Nullable: PC-created POIs (through the existing
		// Admin/Éditeur door) and every POI created before this migration have no
		// symmetric author to expose. Only ever set for POIs created through the
		// new field (Membre) door — that's what lets that door's own
		// creator-may-edit-their-own-POI rule (poi.update/delete) distinguish
		// "mine" from "someone else's", same pattern as
		// poiAssignment.acknowledge/markArrived use for crew membership, applied
		// here to POI ownership instead.
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null',
		}),
		// A POI posed on the fly by "Aller ici"/Alt+clic droit, alongside a
		// dispatch, rather than deliberately catalogued. Calqué nom pour nom sur
		// `assets.temporary` (asset.ts): drives the same "hidden once its reason to
		// exist ends" lifecycle, applied to `poi.list`'s visibility rule instead of a
		// crew-departure trigger. Default false: every existing and explicitly-created
		// POI stays permanent. Never deleted (`poi_assignments.poi_id` is `ON DELETE
		// CASCADE` — deleting the POI would destroy the very dispatch it served, its
		// routes, and orphan the Journal's targetId), only ever hidden by `poi.list`.
		temporary: boolean('temporary').notNull().default(false),
		// Null for every hand-placed POI (no default group). Set
		// once, at `importBatch.create`, never reassigned afterward. SET NULL on the
		// batch's own deletion: `importBatch.delete` archives (see `archivedAt`
		// below) any POI it can't hard-delete *before* removing the batch row, so by
		// the time this FK would fire the remaining rows no longer need the batch to
		// stay hidden — their own `archivedAt` already does that job.
		importBatchId: uuid('import_batch_id').references(() => importBatches.id, {
			onDelete: 'set null',
		}),
		// Set by `importBatch.delete` on a POI it can't hard-delete
		// (referenced by a `poi_assignments` row or by a Journal entry): the POI
		// leaves the map for good but its row, and everything that references it,
		// stays intact for the Journal/Remontée dans le temps to resolve. Distinct
		// from `temporary` (a reversible visibility rule) — this one is
		// never cleared once set, same one-way "insert-only, never un-happens" spirit
		// as the Journal.
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// `poi.list` and every other per-Operation POI read filter on
	// `operationId` alone with no supporting index, the same unindexed-FK gap
	// already fixed on `poiTypes`/`zoneTypes`/`assignments`.
	(table) => [index('points_of_interest_operation_id_idx').on(table.operationId)],
)

// §5.3 — Zone: a polygon drawn on the Operation's map, `interdite` (blocking,
// will feed itinerary computation in a future ticket) or `information`
// (purely visual). Scoped to `operationId` only — no `organizationId` — visible
// to every participating Organization without restriction, same as POI.
// Distinct from POI, which stays strictly point-only from this ticket on.
// (zoneKindEnum is defined in enums.ts, alongside zoneStrokeStyleEnum — the
// Zone Type tables reference it for their `defaultKind`.)
export const zones = pgTable(
	'zones',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		// pre-filled from the chosen `zoneType.defaultKind` at drawing
		// time, then independent (a plain snapshot column, overridable per Zone). A
		// single Zone Type can still yield an `interdite` Zone one time and an
		// `information` Zone another, but by overriding the Type's default rather
		// than deciding blind each time.
		type: zoneKindEnum('type').notNull(),
		zoneTypeId: uuid('zone_type_id')
			.notNull()
			.references(() => zoneTypes.id),
		// GeoJSON Polygon — no PostGIS column, no spatial query needed this pass.
		geometry: jsonb('geometry').notNull().$type<ZoneGeometry>(),
		status: zoneStatusEnum('status').notNull().default('actif'),
		// /§6 — same shape/lifecycle as `pointsOfInterest`'s own pair
		// above: null for a hand-drawn Zone, set once at import, never reassigned;
		// `archivedAt` set by `importBatch.delete` when this Zone can't be
		// hard-deleted. See that table's comments for the full reasoning.
		importBatchId: uuid('import_batch_id').references(() => importBatches.id, {
			onDelete: 'set null',
		}),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Same unindexed-FK gap as `pointsOfInterest` above: every per-Operation
	// Zone read filters on `operationId` alone.
	(table) => [index('zones_operation_id_idx').on(table.operationId)],
)

// Append-only history of a Zone's status transitions — deliberately outside
// /§2.7's GDPR retention/anonymization pipeline (that covers
// position/assignment tracking data; a Zone status change is a map
// administration action, not nominative field tracking). No `updatedAt`,
// same insert-only precedent as `messages`.
export const zoneStatusChanges = pgTable('zone_status_changes', {
	id: uuid('id').primaryKey(),
	zoneId: uuid('zone_id')
		.notNull()
		.references(() => zones.id, { onDelete: 'cascade' }),
	status: zoneStatusEnum('status').notNull(),
	// Was left with no `onDelete` at all, i.e. NO ACTION: deleting a
	// User who had ever raised or lifted a Zone *failed* outright on this FK. SET NULL
	// both unblocks the delete and keeps the status history.
	changedByUserId: text('changed_by_user_id').references(() => users.id, {
		onDelete: 'set null',
	}),
	changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// Timestamped Asset↔POI dispatch (§5.3 "Demande de rendu à un point", CONTEXT.md's POI
// Assignment) — an Asset has 0 or 1 active destination at a time (exclusive on the Asset
// side, same "end the existing one, then insert" application-layer pattern as
// `assignments`), but a POI can have several Assets dispatched to it at once (no
// exclusivity on that side). `endedAt: null` means active; `acknowledgedAt` is the
// crew's "J'ai vu" accusé de réception (§5.3). `arrivedAt` is a second,
// independent signal — set manually ("Je suis arrivé") or automatically via GPS
// proximity, whichever happens first; a dispatch can be acknowledged without having
// arrived, or arrived without ever having been acknowledged.
// The destination is polymorphic: either a fixed POI, or another Asset in
// motion (`targetAssetId`, "rejoindre un autre moyen"). Exactly one of
// `poiId`/`targetAssetId` is non-null (DB-level CHECK below, same hand-written-constraint
// precedent as `auth_members`'s role/status checks, migration 0001) — both columns stay
// nullable rather than a discriminated `destinationType` + single polymorphic id column,
// so each side keeps its own typed FK/cascade instead of losing referential integrity.
export const poiAssignments = pgTable(
	'poi_assignments',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		poiId: uuid('poi_id').references(() => pointsOfInterest.id, { onDelete: 'cascade' }),
		targetAssetId: uuid('target_asset_id').references(() => assets.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
		endedAt: timestamp('ended_at', { withTimezone: true }),
		acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
		arrivedAt: timestamp('arrived_at', { withTimezone: true }),
		// straight-line reference distance for the dispatch progress bar, captured
		// once (see poi-assignment.ts's own comment); never overwritten after being set.
		initialDistanceMeters: doublePrecision('initial_distance_meters'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		// The Moyen's current-dispatch check, run on nearly every dispatch action.
		index('poi_assignments_asset_id_ended_at_idx').on(table.assetId, table.endedAt),
		// The per-Operation active-dispatch list, `operation_id = ? AND ended_at IS NULL`.
		index('poi_assignments_operation_id_ended_at_idx').on(table.operationId, table.endedAt),
		// "is this POI still targeted": looked up by `poi_id` alone.
		index('poi_assignments_poi_id_idx').on(table.poiId),
		// One active Dépêche per Moyen (CONTEXT.md), held by the database too.
		uniqueIndex('poi_assignments_one_active_per_asset_uidx')
			.on(table.assetId)
			.where(sql`ended_at IS NULL`),
	],
)

// §5.4 — append-only history of route computations for a POI Assignment (one row per
// computation, initial + each manual recalculation, never overwritten/deleted). No
// `updatedAt`, same insert-only precedent as `zoneStatusChanges`. `geometry` is nullable —
// only populated when `status` is `ok`. `activeZoneIds` snapshots the `interdite` Zones
// active at computation time, for traceability of what was proposed and on what basis.
//
// `computing` is inserted as its own row the moment a (re)computation
// starts (profile/activeZoneIds already known by then, geometry/duration/distance
// null), then a second row with the final status is appended once it resolves — same
// append-only shape as every other row here, no in-place mutation.
export const poiAssignmentRoutes = pgTable(
	'poi_assignment_routes',
	{
		id: uuid('id').primaryKey(),
		poiAssignmentId: uuid('poi_assignment_id')
			.notNull()
			.references(() => poiAssignments.id, { onDelete: 'cascade' }),
		status: routeStatusEnum('status').notNull(),
		// GeoJSON LineString — no PostGIS column, same precedent as `zones.geometry`.
		geometry: jsonb('geometry').$type<RouteGeometry>(),
		// ORS's own `properties.summary.duration` (seconds), parsed alongside the
		// geometry it already returned; null whenever `status !== 'ok'` or ORS omitted it.
		durationSeconds: doublePrecision('duration_seconds'),
		// ORS's own `properties.summary.distance` (meters), same nullability.
		distanceMeters: doublePrecision('distance_meters'),
		// ORS's own turn-by-turn `segments[].steps[]` (App Terrain Navigation-mode
		// banner), same no-PostGIS jsonb precedent as `geometry` above. Null whenever
		// `status !== 'ok'`; `[]` for an 'ok' route ORS gave no steps for.
		steps: jsonb('steps').$type<RouteStep[]>(),
		profile: assetTypeProfileEnum('profile').notNull(),
		activeZoneIds: jsonb('active_zone_ids').notNull().$type<string[]>(),
		computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	// Every call site (poi-assignment-routing.ts, poi-assignment.ts) fetches a
	// POI Assignment's routes as `WHERE poi_assignment_id = ? ORDER BY computed_at DESC`
	// (latest computation for one dispatch, or every route joined across an Operation's
	// active dispatches then sorted the same way) — one composite index serves both the
	// equality filter and the sort, rather than two single-column indexes that could only
	// ever serve one half each.
	(table) => [
		index('poi_assignment_routes_poi_assignment_id_computed_at_idx').on(
			table.poiAssignmentId,
			table.computedAt.desc(),
		),
	],
)
