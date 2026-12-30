import type { LogEntryEventCode, LogEntryLevel } from '@faufil/domain'

import { STRUCTURE_EVENT_LEVEL } from './operation-structure-log-levels'

// The per-event-code estimate of a `system` Journal entry's severity
// on the 5-tier TAK ladder (1 Low → 5 Severe). Kept beside the emission helper
// (`logSystemEvent`) so every code resolves to exactly one level in one place,
// rather than each call site re-deciding. Anchors from the ADR: a session start
// is 1, an Asset reaching its POI is 3, a future SOS is 5.
// Levels 4 and 5 come from Alertes (ALERT_ESCALATED below, alert-log-levels.ts).
export const LOG_EVENT_CODE_LEVEL: Record<LogEntryEventCode, LogEntryLevel> = {
	// Level 1 — Low: routine / cosmetic (session start, an ordinary create/update).
	OPERATION_PC_SESSION_STARTED: '1',
	OPERATION_FIELD_SESSION_STARTED: '1',
	OPERATION_INVITATION_SENT: '1',
	OPERATION_JOIN_LINK_CREATED: '1',
	OPERATION_JOIN_LINK_REVOKED: '1',
	OPERATION_PUBLIC_LINK_CREATED: '1',
	OPERATION_PUBLIC_LINK_ROTATED: '1',
	OPERATION_PUBLIC_LINK_REVOKED: '1',
	ASSET_CREATED: '1',
	ASSETS_COPIED: '1', // A routine create, in bulk
	ASSETS_IMPORTED: '1', // The same, from a file
	ASSET_UPDATED: '1',
	ASSET_POSITION_SET: '1', // An ordinary edit of a Moyen, done on the map
	POI_CREATED: '1',
	POI_UPDATED: '1',
	ZONE_CREATED: '1',
	// Device telemetry: a tracking tick and the SDK's motion-state transitions
	// say "the device is behaving normally", which is exactly what level 1 is for.
	FIELD_DEVICE_HEARTBEAT: '1',
	FIELD_MOTION_STARTED: '1',
	FIELD_MOTION_STOPPED: '1',
	// A read, not a state change: routine.
	JOURNAL_EXPORTED: '1',
	// A routine catalog-building action, same rung as an ordinary create.
	IMPORT_BATCH_CREATED: '1',
	// Routine map work: drawing, moving, turning a sketch into a POI/Zone.
	LAYER_CREATED: '1',
	LAYER_MOVED: '1',
	LAYER_FEATURE_CONVERTED: '1',
	// Routine map work, one entry per import, refresh or export.
	LAYER_IMPORTED: '1',
	LAYER_LINK_REFRESHED: '1',
	LAYER_EXPORTED: '1',
	OPERATION_EXPORTED: '1', // A read, like the Journal's export
	// Level 2 — Minor: non-critical, localized (a benign status change, a routine
	// assignment, an administrative removal, someone joining).
	OPERATION_INVITATION_ACCEPTED: '2',
	OPERATION_INVITATION_DECLINED: '2', // Like the two below
	OPERATION_MEMBER_ADDED: '2',
	OPERATION_MEMBER_REMOVED: '2',
	OPERATION_MEMBER_ROLE_CHANGED: '2', // Same rung as an add or a removal
	OPERATION_JOIN_LINK_JOINED: '2',
	ASSET_DELETED: '2',
	ASSET_STATUS_CHANGED: '2',
	ASSET_STATUS_RECEIVED_LATE: '2',
	ASSET_TEAM_CHANGED: '2',
	POI_DELETED: '2',
	ZONE_DELETED: '2',
	// An administrative removal, same rung as any other *_DELETED code.
	IMPORT_BATCH_DELETED: '2',
	// A Calque removed with everything in it, an administrative removal.
	LAYER_DELETED: '2',
	ASSIGNMENT_CHANGED: '2',
	// A status transition or a settings change is localized and
	// non-critical, the same rung as ASSET_STATUS_CHANGED.
	OPERATION_STATUS_CHANGED: '2',
	OPERATION_SETTINGS_CHANGED: '2',
	POI_ASSIGNMENT_CREATED: '2',
	POI_ASSIGNMENT_ACKNOWLEDGED: '2',
	POI_ASSIGNMENT_UNASSIGNED: '2',
	// A message the PC sends (base rung; `logSystemEvent`'s `level` override
	// bumps it to '3' when `urgent`: the documented exception to this table's "no per-call
	// level" rule, since urgent-ness isn't knowable from the code alone).
	MESSAGE_SENT: '2',
	UPSTREAM_MESSAGE_SENT: '2',
	MESSAGE_ATTACHMENT_REMOVED: '2',
	// Deliberately 2, not 4. The level-4 example is "an Asset going offline",
	// but that is the PC *observing* a Moyen gone silent — a capability the crew has
	// actually lost. This pair is the device self-reporting a transient network gap it
	// has already survived (the report can only reach the server once connectivity is
	// back), so filing it Critical would paint the Journal orange for driving through a
	// tunnel. Minor/localized is the honest rung; the real "Asset offline" event, when a
	// code exists for it, takes the 4.
	FIELD_CONNECTIVITY_LOST: '2',
	FIELD_CONNECTIVITY_RESTORED: '2',
	// Level 3 — Major: significant operational event worth monitoring (an Asset
	// reaching its POI, a Zone raised, an urgent Message from the PC — see
	// MESSAGE_SENT's own comment above).
	POI_ASSIGNMENT_ARRIVED: '3',
	// A Tournée edited: routine planning, localized to one Moyen.
	TOUR_UPDATED: '2',
	ZONE_STATUS_CHANGED: '3',
	// An Alerte's rung depends on its cause, which the code alone
	// doesn't carry: `ALERT_RAISED` is the second documented exception to "no per-call
	// level" (after urgent MESSAGE_SENT), overridden at the call site by
	// `ALERT_RAISED_LEVEL_BY_CAUSE` (alert-log-levels.ts). The '3' here is the floor, the `battery_low` rung.
	// Acknowledging and closing follow an event already on the Journal, not a new alarm: Major.
	ALERT_RAISED: '3',
	ALERT_ACKNOWLEDGED: '3',
	ALERT_ESCALATED: '4',
	ALERT_CLOSED: '3',
	ALERT_SMS_RECEIVED: '2', // No new Alerte, so no second Notification
	SMS_RECORDS_REFUSED: '2', // Worth reading, but nothing happened on the ground
	// La vie d'une Sortie en solo. Un Check-in reçu est routinier (1), le reste est localisé (2).
	SOLO_OUTING_STARTED: '2',
	SOLO_OUTING_EXTENDED: '2',
	SOLO_OUTING_ENDED: '2',
	NO_NETWORK_ANNOUNCED: '2',
	CHECK_IN_RECEIVED: '1',
	...STRUCTURE_EVENT_LEVEL, // Routine set-up, same rung as LAYER_CREATED
}

// How pre-existing rows migrate from the old 3-value scale to the new
// ladder: `info → 1`, `important → 3`, `critical → 4` (leaving 2 and 5 for values
// only assignable going forward). The data migration's SQL mirrors this table
// (0037_*.sql); this constant is the single documented source it derives from.
export const LEGACY_LOG_LEVEL_REMAP: Record<string, LogEntryLevel> = {
	info: '1',
	important: '3',
	critical: '4',
}
