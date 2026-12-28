// All Drizzle `pgEnum`s, gathered in one dependency-free module (no
// `pgTable` depends on another table's module just to reach an enum) — see
// `schema.ts` for the barrel this is re-exported through.

import { pgEnum } from 'drizzle-orm/pg-core'

export const organizationTierEnum = pgEnum('organization_tier', ['FREE', 'PAID', 'TRIAL'])
export const operationStatusEnum = pgEnum('operation_status', ['PREPARING', 'ACTIVE', 'CLOSED'])
export const operationTypeEnum = pgEnum('operation_type', ['REAL', 'TRAINING'])
export const operationRoleEnum = pgEnum('operation_role', [
	'ADMIN',
	'EDITOR',
	'MEMBER',
	'OBSERVER',
	// Same permissions as MEMBER (domain); this only adds the enum value.
	'ACTEUR',
])
// Organization Role. `authMembers.organizationRole` (Better
// Auth additionalField) stays plain text (no enum type there), but this
// Faufil-owned table can use a real enum like operationRoleEnum does.
export const organizationRoleEnum = pgEnum('organization_role', ['ADMIN', 'EDITOR', 'MEMBER'])
// 'CANCELLED' joined so an Admin/Éditeur can withdraw a still-pending
// invitation (a bad email address, typically) instead of leaving it to expire
// on its own. ⚠️ `ALTER TYPE … ADD VALUE` cannot run in the same transaction
// that uses the new value; it ships in its own migration (0076), same
// precedent as feedbackPlatformEnum's `ios` value above.
export const invitationStatusEnum = pgEnum('invitation_status', [
	'PENDING',
	'ACCEPTED',
	'DECLINED',
	'EXPIRED',
	'CANCELLED',
])
// ORS routing profile (§5.4, future) carried by an Asset Type — not app-enforced
// yet (no routing engine exists), but fixed now so the Asset Type template/copy
// pair doesn't need a later migration to
// add it.
export const assetTypeProfileEnum = pgEnum('asset_type_profile', [
	'pedestrian',
	'vehicle',
	'heavy_vehicle',
	'nautical',
	'aerial',
])
export const zoneStrokeStyleEnum = pgEnum('zone_stroke_style', ['solid', 'dashed'])
// Zone kind — `interdite` (blocking, feeds routing's `avoid_polygons`) or
// `information` (purely visual). Defined here (ahead of zoneTypeTemplates/
// zoneTypes) because their `defaultKind` column references it.
export const zoneKindEnum = pgEnum('zone_kind', ['interdite', 'information'])
// What a `map_layers` row is: raster tiles (the original
// XYZ/WMTS template the browser loads) or an Image calée.
export const mapLayerKindEnum = pgEnum('map_layer_kind', ['tiles', 'image'])

// The nature of a Tracker (a non-User position source). `fake` is the
// first concrete kind (the simulated-Moyen pilot); the enum is deliberately opened
// with the natures CONTEXT.md already names (Meshtastic/APRS/external API/
// Organization) plus `user` for the deferred "mobile app is a Tracker too" north
// star, so adding one later is a value append, not a schema reshape.
export const trackerKindEnum = pgEnum('tracker_kind', [
	'fake',
	'meshtastic',
	'aprs',
	'external_api',
	'organization',
	'user',
])

// The reception mode of an Organization Tracker. A single
// `kind='meshtastic'` is discriminated by `mode`, not split into two kinds: the
// registry, binding, injection, `positions`, recompute and telemetry are identical;
// only provisioning and reception differ. `private` = an Operation-specific encrypted
// Meshtastic channel (PSK), received via an App PC serial bridge; `public` = the open
// Meshtastic channel (unencrypted position), received via a public MQTT daemon. The
// explicit-safety of `public` is surfaced as a loud "⚠️ unencrypted" UI badge, not a
// schema branch.
export const organizationTrackerModeEnum = pgEnum('organization_tracker_mode', [
	'private',
	'public',
])

// §5.3 — Zone: a polygon drawn on the Operation's map, `interdite` (blocking,
// will feed itinerary computation in a future ticket) or `information`
// (purely visual).
export const zoneStatusEnum = pgEnum('zone_status', ['actif', 'levé'])

// `computing` is inserted as its own row the moment a (re)computation
// starts (profile/activeZoneIds already known by then, geometry/duration/distance
// null), then a second row with the final status is appended once it resolves — same
// append-only shape as every other row here, no in-place mutation.
export const routeStatusEnum = pgEnum('route_status', [
	'computing',
	'ok',
	'not_found',
	'unavailable',
])

// The two file formats a Lot d'import can be parsed from.
// KML is converted to GeoJSON client-side before it ever reaches the server
// (see `importBatch.create`'s own comment) — this column is provenance only,
// never a parse-time discriminant on the server.
export const importFormatEnum = pgEnum('import_format', ['geojson', 'kml'])

// Three tiers (extending the original two): `ORGANIZATION` and
// `OPERATION` keep their earlier meanings unchanged (`OPERATION` is the old
// `PUBLIC` value, renamed — "whole Operation", not "external observers" as
// the first design assumed, since the existing code already used it
// that way). New `PUBLIC`
// widens one step further, matching Broadcast's own three-tier ceiling
// — unused by any event type in this initial pass, kept for parity.
export const logEntryVisibilityEnum = pgEnum('log_entry_visibility', [
	'ORGANIZATION',
	'OPERATION',
	'PUBLIC',
])

// `manual` (human-authored narrative) vs `system` (automatic record of a
// notable action). Journal holds the latter too rather than
// introducing a second table.
export const logEntryKindEnum = pgEnum('log_entry_kind', ['manual', 'system'])

// Populated only for `kind: 'system'` — a PC operator's triage signal,
// absent (null) for `manual`.
// 5-tier TAK severity ladder (1 Low → 5 Severe), replacing the
// former info/important/critical. Numeric string values for ordered compares.
export const logEntryLevelEnum = pgEnum('log_entry_level', ['1', '2', '3', '4', '5'])

// Collapses the three parallel messaging systems (Chat d'équipe,
// Broadcast, Upstream Message) into one.
export const messageTargetTypeEnum = pgEnum('message_target_type', [
	'operation',
	'organization',
	'team',
	'asset',
])

// Which of navis-website's two landing-page buttons produced a signup.
// A closed set (the form has exactly these two calls to action), so a pgEnum
// rather than open text. The column is nullable, not defaulted: rows written
// before this shipped came from a form that already had both buttons, so their
// intent is genuinely unknown and must not be back-labelled as either value.
export const waitlistIntentEnum = pgEnum('waitlist_intent', ['demo', 'waitlist'])

// Feedback — the platform-level tester→operator channel. Closed
// sets get a pgEnum (unlike `instance_audit_log`'s open text `action`): the
// taxonomy, the triage lifecycle, and the two source apps/platforms are all
// deliberately finite.
export const feedbackKindEnum = pgEnum('feedback_kind', ['bug', 'idea', 'other'])
export const feedbackStatusEnum = pgEnum('feedback_status', ['new', 'archived'])
export const feedbackAppEnum = pgEnum('feedback_app', ['command', 'field'])
// `ios` joined when the iOS App Terrain became a first-class feedback surface.
// ⚠️ `ALTER TYPE … ADD VALUE` cannot run in the same transaction that uses the new
// value; it ships in its own migration (0048) ahead of the column changes (0049) so
// its transaction commits first.
export const feedbackPlatformEnum = pgEnum('feedback_platform', ['web', 'android', 'ios'])

// Which OS the registered device runs — a closed set (the only two App Terrain
// platforms), unlike `channel` (in platform.ts). It decides nothing on its own; the
// dispatcher routes on `channel`. Kept for observability/debugging and so a
// platform-specific cleanup (e.g. an APNs sweep) can target rows without parsing
// the address.
export const devicePlatformEnum = pgEnum('device_platform', ['android', 'ios'])

// Une Alerte, cinq causes, un seul chemin. États : ouverte, prise en
// charge, close. `closeReason` dit comment elle a fini (`lifted` : levée à la main).
export const alertCauseEnum = pgEnum('alert_cause', [
	'sos',
	'check_in_missed',
	'signal_lost',
	'battery_low',
	// Le téléphone ne bouge plus et personne n'a répondu.
	'no_movement',
])
export const alertStateEnum = pgEnum('alert_state', ['open', 'acknowledged', 'closed'])
export const alertCloseReasonEnum = pgEnum('alert_close_reason', [
	'lifted',
	'news_received',
	'recharged',
	'outing_ended',
])
