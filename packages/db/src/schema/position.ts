// Position/Tracker domain: raw readings, non-User sources, and the recomputed
// Asset Position projection (see `schema.ts` for the barrel this is
// re-exported through).

import { sql } from 'drizzle-orm'
import { check, doublePrecision, index, integer, pgTable, primaryKey } from 'drizzle-orm/pg-core'
import { text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

import { users } from '../auth-schema'
import { assets } from './asset'
import { connectors } from './connector'

export * from './connector'
import { organizationTrackerModeEnum, trackerKindEnum } from './enums'
import { operations, organizations } from './organization'

// Raw position readings (Tracker/History, §2.6/§2.7) — a TimescaleDB hypertable on
// `capturedAt`, hand-added in the migration since Drizzle has no hypertable
// DSL. `capturedAt` is the client-supplied GPS timestamp, not server receipt time
// (preserves real chronology through the offline queue of §4's degraded mode).
// TimescaleDB requires any unique/primary key to include the partition column, hence
// the composite `(id, capturedAt)` primary key below instead of `id` alone. Never
// updated after insert — no `updatedAt`.
export const positions = pgTable(
	'positions',
	{
		id: uuid('id').notNull(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		// A raw reading's source is either a User (via their Assignment,
		// the existing human/app path) or a Tracker (a non-User source). `userId`
		// was NOT NULL; it's now nullable, with a new `trackerId` beside it and a
		// CHECK that exactly one is set. Existing rows keep `userId` (trackerId null);
		// no back-migration. `assetId` stays NOT NULL either way — every reading still
		// resolves to exactly one Moyen (the source⇒Moyen polymorphism moved to
		// `trackers`, it didn't disappear).
		// SET NULL, not cascade: an anonymized position row keeps its
		// track (lat/lon/asset/time) and loses only the person. Cascade did the exact
		// opposite of the rule "keep the rows, drop the identifier".
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		trackerId: uuid('tracker_id').references(() => trackers.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id, { onDelete: 'cascade' }),
		lat: doublePrecision('lat').notNull(),
		lon: doublePrecision('lon').notNull(),
		accuracy: doublePrecision('accuracy').notNull(),
		heading: doublePrecision('heading'),
		speed: doublePrecision('speed'),
		batteryLevel: integer('battery_level'),
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.id, table.capturedAt] }),
		// Bare column names, not `${table.userId}` — that interpolates a
		// table-qualified `"positions"."user_id"`, which Postgres rejects inside an
		// `ALTER TABLE ADD CONSTRAINT ... CHECK` (reads it as a missing FROM-clause
		// entry). A table-level CHECK already scopes to its own columns.
		// Relaxed from "exactly one" to **at most one**, and renamed to
		// match. An anonymized row has neither source: no User (deleted, SET NULL above)
		// and no Tracker (User positions don't go through a Tracker yet, so User rows never
		// had one). That orphaned-trail state is deliberate — `instance-admin.ts` already
		// assumed it — and "exactly one" made it unrepresentable. Setting *both* is still
		// forbidden, which is what the constraint was really there to prevent.
		check(
			'positions_source_at_most_one',
			sql`NOT (user_id IS NOT NULL AND tracker_id IS NOT NULL)`,
		),
		// Idempotence, enforced by the database rather than trusted from the
		// client (`onLocation`/`onHeartbeat` and retries both re-send the same reading).
		//
		// Business identity: a person is in one place at one instant. Deliberately NOT
		// keyed on `asset_id`/`operation_id` too — that would weaken the dedup (the
		// same reading under a reassigned Moyen would slip through) while protecting
		// nothing.
		//
		// `captured_at` is included because it is the hypertable's partition column
		// and TimescaleDB requires every unique index to contain it — a constraint that
		// happens to coincide exactly with the business key.
		//
		// NULLS DISTINCT (the Postgres default) is load-bearing: Tracker-sourced and
		// anonymized rows carry `user_id IS NULL` and must never collide.
		uniqueIndex('positions_user_captured_at_uniq').on(table.userId, table.capturedAt),
		// The same rule for a Tracker: the second copy of a reading inserts and broadcasts nothing.
		uniqueIndex('positions_tracker_captured_at_uniq').on(table.trackerId, table.capturedAt),
		// `recomputeAssetPosition` (`packages/shared/src/realtime.ts`) ran two
		// Tracker-path queries against `positions` with no supporting index (neither
		// `asset_id` nor a `tracker_id` prefix serving them existed then), so both fell back to a full
		// sequential hypertable scan on every single position report — measured in
		// production at 820ms/4.4M rows scanned per call, ~4 CPU·seconds, and the
		// identified root cause of Postgres eating 4-5 cores continuously.
		//
		// Two indexes, not one, because the two queries have genuinely different shapes
		// and a single composite can't serve both efficiently:
		//
		// `positions_asset_captured_at_idx` on `(asset_id, captured_at DESC)` serves
		// `SELECT DISTINCT tracker_id WHERE asset_id = $1 AND captured_at >= $cutoff` —
		// the equality prefix (`asset_id`) then the range column (`captured_at`) lets
		// Postgres push both down as an Index Cond, bounding the scan by the time window.
		// `tracker_id` is left out on purpose: it would break that Index Cond.
		index('positions_asset_captured_at_idx').on(table.assetId, table.capturedAt.desc()),
		// `positions_tracker_asset_captured_at_idx` on
		// `(tracker_id, asset_id, captured_at DESC)` serves the per-Tracker latest-reading
		// lookup — `WHERE tracker_id = $1 AND asset_id = $2 ORDER BY captured_at DESC
		// LIMIT 1` — with both filters as an Index Cond and the sort already satisfied by
		// the index's own order, the same shape as `positions_user_captured_at_uniq`
		// above serves the User path. Partial (`tracker_id IS NOT NULL`) for the same
		// reason that index is a plain btree rather than unique here: a row can carry
		// `tracker_id IS NULL` (User-sourced or anonymized), and this index
		// exists only to serve Tracker-sourced lookups.
		index('positions_tracker_asset_captured_at_idx')
			.on(table.trackerId, table.assetId, table.capturedAt.desc())
			.where(sql`tracker_id IS NOT NULL`),
		// `positions` carried no index at all on `operation_id`, so every
		// per-Operation query fell back to a full hypertable scan (measured: 4.36M
		// rows). Three call sites share this exact gap and this one composite index
		// serves all three, `operation_id` leading so it also covers the two
		// operation-scoped-only callers:
		//   - `history-retention.ts`'s anonymization sweep and every Operation
		//     `DELETE` cascade: `WHERE operation_id = $1` alone.
		//   - `positionRouter.listLatestByUser` (Équipes panel):
		//     `SELECT DISTINCT ON (user_id) ... WHERE operation_id = $1 ORDER BY
		//     user_id, captured_at DESC` — the equality prefix plus the exact
		//     DISTINCT ON/ORDER BY column order lets Postgres serve the whole query
		//     from this index with no separate sort.
		index('positions_operation_user_captured_at_idx').on(
			table.operationId,
			table.userId,
			table.capturedAt.desc(),
		),
		// `instanceAdmin.listTrackerFreshness` spans every Operation, bounded by
		// `received_at >= cutoff`; this index turns that bound into a ranged Index Scan.
		index('positions_received_at_idx').on(table.receivedAt.desc()),
	],
)

// A Tracker is a non-User position source (the base of the unified
// injection channel; `fake` is its pilot consumer). A regular table, not a hypertable
// (unlike `positions`): one long-lived row per source, not a time-series. The
// source⇒Moyen link is polymorphic and lives here now: `assetId` for a fake/device
// Tracker fixed to one Moyen, `userId` for a future User Tracker whose Moyen is
// resolved dynamically via its Assignment — exactly one is set (CHECK). `secretHash`
// is the injection token hashed (never stored in clear); a device authenticates as
// itself on `tracker.report`, validated against this.
export const trackers = pgTable(
	'trackers',
	{
		id: uuid('id').primaryKey(),
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id, { onDelete: 'cascade' }),
		kind: trackerKindEnum('kind').notNull(),
		label: text('label').notNull(),
		// Unique so `tracker.report` resolves a presented secret to its Tracker by a
		// single indexed lookup on the hash (the clear token is never derivable from it).
		// Nullable for a `meshtastic` binding: a LoRa device is radio-mute
		// and never authenticates itself; `tracker.reportByNode` (T2) resolves `nodeId →
		// active binding` server-side and the *gateway's* session auth is the trust
		// boundary, so a per-binding secret would be a useless ceremony. Every other kind
		// still requires one — enforced by `trackers_secret_hash_unless_meshtastic` below,
		// in the database as well as the app layer — so the socle's secret-authenticated report path
		// (`tracker.report`) is unchanged. (Postgres unique allows multiple NULLs, so any
		// number of meshtastic bindings can coexist.)
		secretHash: text('secret_hash').unique(),
		// Binding to the durable Organization Tracker registry. Null for
		// `fake`/`user` Trackers (no durable hardware behind them); set for a `meshtastic`
		// binding. `set null` on delete keeps this Tracker row and its position history
		// intact if the registry device is later removed, rather than cascade-wiping it.
		organizationTrackerId: uuid('organization_tracker_id').references(
			() => organizationTrackers.id,
			{ onDelete: 'set null' },
		),
		// The clear injection token, stored ONLY for `fake` Trackers so
		// the decoupled `fake-positions` driver can discover it via the
		// TRAINING+Admin-gated `tracker.list`. Null for any non-fake Tracker (its
		// real devices authenticate with a secret shown once at provisioning and never
		// listed — `secretHash` alone). Storing plaintext is acceptable precisely
		// because a fake Tracker only ever lives on a `TRAINING` Operation (structurally
		// no real data at stake); the report path still validates against `secretHash`.
		secret: text('secret'),
		userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
		assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'cascade' }),
		// The spawn point the `fake-positions` driver seeds its per-tick
		// motion from (kept in the driver's memory, not re-read from `asset_positions`).
		// Stored at provisioning; the Moyen isn't placed on the map until the driver's
		// first `tracker.report`. Null for a non-fake Tracker.
		spawnLat: doublePrecision('spawn_lat'),
		spawnLon: doublePrecision('spawn_lon'),
		batteryLevel: integer('battery_level'),
		firmwareVersion: text('firmware_version'),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		// A `meshtastic` binding is *ended* (this stamp), not deleted, at
		// unassign / operation end, so the device's affectation history survives as its
		// successive bindings. Null = live: the one binding `tracker.reportByNode`
		// resolves a node id to. (Irrelevant to `fake`/`user` Trackers, which are removed
		// outright rather than ended — it simply stays null for them.)
		endedAt: timestamp('ended_at', { withTimezone: true }),
	},
	() => [
		// Bare column names — see the note on `positions_source_exactly_one` above.
		check('trackers_owner_exactly_one', sql`(user_id IS NULL) <> (asset_id IS NULL)`),
		// A registry binding (`meshtastic`, or `external_api` for a
		// Connector's device) is resolved by its device id, not a secret; every other kind
		// carries one, so the secret-authenticated `tracker.report` keeps its guarantee.
		check(
			'trackers_secret_hash_unless_registry',
			sql`secret_hash IS NOT NULL OR kind IN ('meshtastic', 'external_api')`,
		),
	],
)

// The durable, Organization-scoped registry of physical Trackers
// (Meshtastic nodes today; `balise_gps`… later), the model behind CONTEXT.md's
// long-deferred "Organization Tracker". Distinct from `trackers` above, which is the
// per-Operation *binding* row (a device affected to a Moyen for one Operation); the
// binding points here via `trackers.organization_tracker_id`, and a device's
// affectation history is its successive bindings. The health columns are a
// denormalized mirror refreshed on every report (T2), so the "Mes balises" list (T3)
// renders without a join back through the bindings.
export const organizationTrackers = pgTable(
	'organization_trackers',
	{
		id: uuid('id').primaryKey(),
		organizationId: uuid('organization_id')
			.notNull()
			.references(() => organizations.id, { onDelete: 'cascade' }),
		// `meshtastic`, or `external_api` for a device enrolled through a Connector.
		kind: trackerKindEnum('kind').notNull(),
		// Meshtastic only; null for a Connector's device.
		mode: organizationTrackerModeEnum('mode'),
		// The Connector this device reports through. Deleting a Connector that
		// still has devices is refused by the router; the FK (no action) backs it up.
		connectorId: uuid('connector_id').references(() => connectors.id),
		// How often the device sends, 10 s to 24 h, prefilled by the type.
		reportIntervalSeconds: integer('report_interval_seconds'),
		// The device identifier: Meshtastic node id, Traccar `uniqueId`, IMEI…
		nodeId: text('node_id').notNull(),
		label: text('label').notNull(),
		// Denormalized device-health mirror, refreshed on each report (T2). Null until the
		// device's first report lands.
		lastBatteryLevel: integer('last_battery_level'),
		lastFirmwareVersion: text('last_firmware_version'),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		// A Meshtastic node belongs to one Organization's fleet; a Connector's device is
		// unique within its Connector only (two Traccar servers may share an id).
		uniqueIndex('organization_trackers_org_node_uidx')
			.on(table.organizationId, table.nodeId)
			.where(sql`connector_id IS NULL`),
		uniqueIndex('organization_trackers_connector_node_uidx').on(table.connectorId, table.nodeId),
		check(
			'organization_trackers_connector_kind',
			sql`(connector_id IS NOT NULL) = (kind = 'external_api')`,
		),
		check('organization_trackers_mode_meshtastic', sql`kind <> 'meshtastic' OR mode IS NOT NULL`),
		check(
			'organization_trackers_report_interval_range',
			sql`report_interval_seconds IS NULL OR report_interval_seconds BETWEEN 10 AND 86400`,
		),
	],
)

// The per-Operation Meshtastic channel config (1:1 with an Operation),
// generated at the Operation's first private provisioning (generation is T4; this table
// is the schema + gated storage). Every beacon on the Operation and every poste's
// receiver node share this channel. The PSKs are **sensitive** — they are the channel
// keys, so anyone holding them can decrypt the Operation's mesh; they are stored
// server-side (gated Admin/Éditeur, encrypted-at-rest at the access layer) precisely so
// a second poste can configure its receiver and decrypt. Two channels are provisioned
// (position + messages); Faufil consumes only the position for now (the messages channel
// is provisioned-but-unconsumed, a separate deferred epic).
export const operationMeshtasticChannels = pgTable('operation_meshtastic_channels', {
	id: uuid('id').primaryKey(),
	operationId: uuid('operation_id')
		.notNull()
		.unique()
		.references(() => operations.id, { onDelete: 'cascade' }),
	channelName: text('channel_name').notNull(),
	positionPsk: text('position_psk').notNull(),
	messagesPsk: text('messages_psk').notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Current-state projection of an Asset's displayed position (§2.6 level 2) —
// an accuracy-weighted average of every currently-assigned User's latest raw position,
// recomputed and upserted on every new report rather than computed at read time. Not a
// hypertable — one row per Asset, overwritten in place. `lastCapturedAt` is what the
// client compares against for "perdu de vue" staleness.
// `accuracy: null` means this row came from a manual placement (map drag/"Placer sur la
// carte"), not a real GPS reading — the next `recomputeAssetPosition` run overwrites it
// wholesale with a real number, no precedence flag needed (workspace manual-placement
// feature).
// `heading`/`speed` are deliberately **not** weighted-averaged like lat/lon —
// heading is circular (10°/350° would average to the opposite direction 180°) — instead
// taken from whichever crew member's raw reading is most recently `capturedAt`. Both
// null for a manual placement or a Tracker report that never carried them.
export const assetPositions = pgTable('asset_positions', {
	assetId: uuid('asset_id')
		.primaryKey()
		.references(() => assets.id, { onDelete: 'cascade' }),
	operationId: uuid('operation_id')
		.notNull()
		.references(() => operations.id, { onDelete: 'cascade' }),
	lat: doublePrecision('lat').notNull(),
	lon: doublePrecision('lon').notNull(),
	accuracy: doublePrecision('accuracy'),
	heading: doublePrecision('heading'),
	speed: doublePrecision('speed'),
	lastCapturedAt: timestamp('last_captured_at', { withTimezone: true }).notNull(),
	relayedRecordId: uuid('relayed_record_id'), // Its Origine, as `messages`; null over internet
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Append-only history of assetPositions' own recomputes (the map trail) —
// one row per `recomputeAssetPosition` run, never overwritten, unlike assetPositions
// itself. Deliberately persists the *computed* Asset Position (crew-accuracy-weighted
// average), not raw per-Tracker `positions` rows — a trail reconstructed by joining raw
// positions through Assignment history would jump between individual crew members for a
// multi-crew Asset instead of following the same smoothed line the live marker shows
// (an option rejected on purpose). The History retention/anonymization regime of
// `positions` applies here once that job exists; it is not built yet.
// `heading`/`speed` mirror `assetPositions`' own — same "latest capturedAt
// wins, never averaged" rule, carried through to every trail point.
//
// A TimescaleDB hypertable on `capturedAt`, hand-added in the migration since
// Drizzle has no hypertable DSL (same idiom as `positions` above): 1-day chunks,
// compression beyond 7 days, deliberately no retention policy (this table carries no
// `userId`, so anonymization doesn't apply, and compression alone already gets 10-20x).
// TimescaleDB requires the partition column in every unique/primary key, hence the
// composite `(id, capturedAt)` primary key below instead of `id` alone.
export const assetPositionHistory = pgTable(
	'asset_position_history',
	{
		id: uuid('id').notNull(),
		assetId: uuid('asset_id')
			.notNull()
			.references(() => assets.id), // no cascade: asset-position-history-deletion.ts
		// Kept alongside assetId (same redundancy assetPositions itself already
		// carries) so `listHistory` scopes directly without an assets join.
		operationId: uuid('operation_id')
			.notNull()
			.references(() => operations.id), // no cascade either
		lat: doublePrecision('lat').notNull(),
		lon: doublePrecision('lon').notNull(),
		heading: doublePrecision('heading'),
		speed: doublePrecision('speed'),
		// The GPS timestamp the trail is actually drawn against, carried over from
		// the freshest contributing reading (`recomputeAssetPosition`'s `lastCapturedAt`,
		// the same value `assetPositions.lastCapturedAt` already stores).
		//
		// `computedAt` below is the *server processing* time, and using it to draw a trail
		// silently works only while reports arrive promptly. When ~300 buffered positions
		// land at once after a network catch-up, every row gets a `computedAt` compressed
		// into the few minutes of the flush instead of spread over the hour actually
		// travelled — so a sampler stepping by `computedAt` throws away almost everything
		// between the first and last row of the burst. The trip's middle was never
		// mis-computed; it was sampled out of existence (real trace, 12/08/2026).
		//
		// Both columns are kept: `computedAt` still answers "when did the server process
		// this", which is what a latency investigation needs, and it is the one honest
		// value for rows written before this column existed.
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.id, table.capturedAt] }),
		// No index at all beyond the PK, so `replay.ts`'s
		// `WHERE operation_id = $1 AND asset_id IN (...) AND captured_at >= $since
		// [AND captured_at <= $until] ORDER BY captured_at DESC` (the map trail/replay
		// window) fell back to a full hypertable scan. `operation_id` leads (also
		// covers `replay.ts`'s other `WHERE operation_id = $1` lookup on its own),
		// `asset_id` next for the `IN (...)` filter, `captured_at DESC` last so the
		// range filter and the ORDER BY are both satisfied by the same index.
		index('asset_position_history_operation_asset_captured_idx').on(
			table.operationId,
			table.assetId,
			table.capturedAt.desc(),
		),
	],
)
