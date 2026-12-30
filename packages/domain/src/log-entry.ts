import { z } from 'zod'

import { matchesDateRange, matchesNullableSet, matchesSet, matchesText } from './filter-match'
import { STRUCTURE_EVENT_CODES, STRUCTURE_TARGET_TYPES } from './operation-structure-log-codes'
import { MAX_LONG_TEXT_LENGTH } from './text-bounds'

// CONTEXT.md — Journal entry: `kind: 'manual'` is free-text, human-authored
// operational log kept by an Operation's PC; `kind: 'system'` is an automatic
// record of a notable operational action.
// Immutable for both kinds: no update/delete anywhere in log-entry.ts's router.
export const logEntryKindSchema = z.enum(['manual', 'system'])
export type LogEntryKind = z.infer<typeof logEntryKindSchema>

// `ORGANIZATION` and `OPERATION` keep their earlier meanings (`OPERATION` is
// the renamed former `PUBLIC`); new `PUBLIC` widens one step further, matching
// Broadcast's ceiling (see schema.ts's own comment).
export const logEntryVisibilitySchema = z.enum(['ORGANIZATION', 'OPERATION', 'PUBLIC'])
export type LogEntryVisibility = z.infer<typeof logEntryVisibilitySchema>

// A `manual` entry never addresses `PUBLIC` — it has no target to be external
// to — so the composer's own input schema is narrower than the full
// column type.
export const manualLogEntryVisibilitySchema = z.enum(['ORGANIZATION', 'OPERATION'])

// The 5-tier TAK severity ladder (1 Low/Blue → 2 Minor/Green →
// 3 Major/Yellow → 4 Critical/Orange → 5 Severe/Red), replacing the former
// 3-value info/important/critical scale. Numeric string values so a future
// "level ≥ N" threshold is a plain ordered compare. Always set for
// `kind: 'system'` (estimated per event code); optional for `kind: 'manual'`.
export const logEntryLevelSchema = z.enum(['1', '2', '3', '4', '5'])
export type LogEntryLevel = z.infer<typeof logEntryLevelSchema>

// The kind of entity a `system` entry's target points at — an open, code-level
// set: adding one is a new literal + call site, not a migration.
export const logEntryTargetTypeSchema = z.enum([
	'asset',
	'poi',
	'zone',
	'poiAssignment',
	// Both directions of the Message ('broadcast'/'upstreamMessage' folded in).
	'message',
	'operationInvitation',
	'operationJoinLink',
	'operationPublicLink',
	'importBatch',
	// A Calque and a Source: the public link reads only those shown by default.
	'layer',
	'mapLayer',
	...STRUCTURE_TARGET_TYPES, // The rest of an Operation's own structure
])
export type LogEntryTargetType = z.infer<typeof logEntryTargetTypeSchema>

// Event codes: covering one more mutation is a constant and a call site.
export const logEntryEventCodeSchema = z.enum([
	'OPERATION_PC_SESSION_STARTED',
	'OPERATION_FIELD_SESSION_STARTED',
	'OPERATION_INVITATION_SENT',
	'OPERATION_INVITATION_ACCEPTED',
	'OPERATION_INVITATION_DECLINED', // Like the two below
	'OPERATION_MEMBER_ADDED',
	'OPERATION_MEMBER_REMOVED',
	'OPERATION_MEMBER_ROLE_CHANGED', // By someone else, or taken alone
	'OPERATION_JOIN_LINK_CREATED',
	'OPERATION_JOIN_LINK_REVOKED',
	'OPERATION_JOIN_LINK_JOINED',
	// The public read-only demo link.
	'OPERATION_PUBLIC_LINK_CREATED',
	'OPERATION_PUBLIC_LINK_ROTATED',
	'OPERATION_PUBLIC_LINK_REVOKED',
	// `operation.update`: a status transition has its own code (a lifecycle
	// fact, sought apart from settings); every other field lands under the second one.
	'OPERATION_STATUS_CHANGED',
	'OPERATION_SETTINGS_CHANGED',
	'ASSET_CREATED',
	'ASSET_UPDATED',
	'ASSET_DELETED',
	'ASSET_STATUS_CHANGED',
	'ASSET_STATUS_RECEIVED_LATE', // A deposited status older than the current one: nothing changed
	'ASSET_POSITION_SET', // Placed by hand on the map (`position.setManualPosition`)
	'ASSETS_COPIED', // One entry per « Reprendre des moyens », never one per Moyen
	'ASSETS_IMPORTED', // One entry per file imported, never one per Moyen
	// The App Terrain device reporting on itself — see `fieldDeviceEventCodeSchema`
	// below, which is the subset the device is actually allowed to emit.
	'FIELD_DEVICE_HEARTBEAT',
	'FIELD_MOTION_STARTED',
	'FIELD_MOTION_STOPPED',
	'FIELD_CONNECTIVITY_LOST',
	'FIELD_CONNECTIVITY_RESTORED',
	// The Moyen moved between Teams (a distinct event from a generic ASSET_UPDATED, so
	// it can carry its own categorical Notification to the crew).
	'ASSET_TEAM_CHANGED',
	'POI_CREATED',
	'POI_UPDATED',
	'POI_DELETED',
	'ZONE_CREATED',
	'ZONE_STATUS_CHANGED',
	'ZONE_DELETED',
	'ASSIGNMENT_CHANGED',
	'POI_ASSIGNMENT_CREATED',
	'POI_ASSIGNMENT_ACKNOWLEDGED',
	'POI_ASSIGNMENT_ARRIVED',
	// Unassign, from the PC or the self-service door.
	'POI_ASSIGNMENT_UNASSIGNED',
	// Every gesture on a Tournée (POI planifié added, removed, reordered,
	// pinned, deleted, advanced). One entry per gesture; the crew is notified when the
	// author isn't part of it.
	'TOUR_UPDATED',
	// One code per direction: MESSAGE_SENT, the PC's; UPSTREAM_MESSAGE_SENT, the field's.
	'MESSAGE_SENT',
	'UPSTREAM_MESSAGE_SENT',
	'MESSAGE_ATTACHMENT_REMOVED', // By an Admin; never the file's name
	// The trace `logEntry.exportEntries` writes in the same call
	// it renders a complete Journal extract, so the extraction can't happen without
	// leaving this record (auteur/période/filtres/format live in `description`, a
	// human-readable summary like every other `system` entry, not a structured field).
	'JOURNAL_EXPORTED',
	// /§6 — one entry per import (auteur, nom du lot, décomptes),
	// never one per created POI/Zone (that would spam the Journal on a 2000-
	// feature import); one entry per deletion (décompte supprimés/archivés).
	'IMPORT_BATCH_CREATED',
	'IMPORT_BATCH_DELETED',
	// A Calque created, deleted (with its count) or moved, an Objet converted
	// into a POI or a Zone. One entry per action, never one per vertex or per Objet edited.
	'LAYER_CREATED',
	'LAYER_DELETED',
	'LAYER_MOVED',
	'LAYER_FEATURE_CONVERTED',
	// /§12 — import, Calque lié refreshed, GeoJSON export.
	'LAYER_IMPORTED',
	'LAYER_LINK_REFRESHED',
	'LAYER_EXPORTED',
	'OPERATION_EXPORTED', // The zip export, written before its first byte
	// Every state change of an Alerte is a `system` entry, hence the
	// source of its Notifications. `ALERT_ESCALATED` is reserved for the
	// escalation ticket; nothing emits it yet.
	'ALERT_RAISED',
	'ALERT_ACKNOWLEDGED',
	'ALERT_ESCALATED',
	'ALERT_CLOSED',
	'ALERT_SMS_RECEIVED', // The same SOS also came by SMS, confirmed by the Coordination
	'SMS_RECORDS_REFUSED', // Records deposited with a bad signature, once per deposit
	// §4: Sortie en solo, absence de réseau annoncée, Check-in reçu.
	'SOLO_OUTING_STARTED',
	'SOLO_OUTING_EXTENDED',
	'SOLO_OUTING_ENDED',
	'NO_NETWORK_ANNOUNCED',
	'CHECK_IN_RECEIVED',
	...STRUCTURE_EVENT_CODES,
])
export type LogEntryEventCode = z.infer<typeof logEntryEventCodeSchema>

// The codes the App Terrain device may report about *itself* (its own tracking
// heartbeat, its motion-state transitions, its connectivity). Carved out of the full
// set with `.extract` rather than written out a second time: the device-facing tRPC
// input, the provider's subscriptions and the headless task all narrow to this one
// list, and a typo here fails to compile instead of drifting.
//
// A strict subset by design — this is the only door the device writes the Journal
// through, so every code reachable from it has to be one the device can legitimately
// claim about itself.
export const fieldDeviceEventCodeSchema = logEntryEventCodeSchema.extract([
	'FIELD_DEVICE_HEARTBEAT',
	'FIELD_MOTION_STARTED',
	'FIELD_MOTION_STOPPED',
	'FIELD_CONNECTIVITY_LOST',
	'FIELD_CONNECTIVITY_RESTORED',
])
export type FieldDeviceEventCode = z.infer<typeof fieldDeviceEventCodeSchema>

export const logEntrySchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	authorId: z.string(),
	kind: logEntryKindSchema,
	// Unbounded on read: `MAX_LONG_TEXT_LENGTH` gates new writes only, so an
	// older over-limit row still reads back instead of 500ing logEntry.list.
	content: z.string().min(1),
	visibility: logEntryVisibilitySchema,
	targetType: logEntryTargetTypeSchema.nullable(),
	targetId: z.string().uuid().nullable(),
	targetLabel: z.string().nullable(),
	code: z.string().nullable(),
	level: logEntryLevelSchema.nullable(),
	createdAt: z.date(), // arrival on the server
	// When it happened, if earlier than its arrival (a message held
	// offline). The Operation's Journal sorts and filters on `logEntryTime`.
	occurredAt: z.date().nullable(),
})
export type LogEntry = z.infer<typeof logEntrySchema>
export const logEntryTime = (entry: Pick<LogEntry, 'createdAt' | 'occurredAt'>): Date =>
	entry.occurredAt ?? entry.createdAt

export const createLogEntryInputSchema = z.object({
	operationId: z.string().uuid(),
	content: z.string().min(1).max(MAX_LONG_TEXT_LENGTH),
	visibility: manualLogEntryVisibilitySchema,
	// A manual entry may now carry an operator-chosen severity on the
	// same 5-tier ladder; omitted ⇒ no level (renders without a severity badge,
	// as manual entries did before this ticket).
	level: logEntryLevelSchema.optional(),
})
export type CreateLogEntryInput = z.infer<typeof createLogEntryInputSchema>

// server-side filters for `logEntry.list`. `FIELD_DEVICE_HEARTBEAT` writes one
// `system` entry per device per beat, so on a busy Operation the router's 200-row window
// covers minutes, not the Operation's whole history — a filter applied only after that
// window is fetched (client-side) would just be filtering *within* an already-saturated
// window. Every axis is optional and independent; omitting an axis means "no constraint
// on it" — a filter with every axis omitted must be indistinguishable from no filter at
// all (packages/shared's `logEntry.list` backward-compatibility guarantee).
export const logEntryFilterSchema = z.object({
	levels: z.array(logEntryLevelSchema).optional(),
	// A `manual` entry with no operator-chosen severity has `level: null`. Rather than
	// smuggling a sentinel into the 5-tier TAK enum, "include the level-less ones" is
	// its own boolean axis, same reasoning as `includeNoTarget` below.
	includeNoLevel: z.boolean().optional(),
	kinds: z.array(logEntryKindSchema).optional(),
	targetTypes: z.array(logEntryTargetTypeSchema).optional(),
	// `manual` entries never carry a target — `includeNoTarget` decides whether they
	// pass a `targetTypes` filter rather than being silently excluded by it.
	includeNoTarget: z.boolean().optional(),
	// `z.coerce.date()`, not `z.date()`: this is a tRPC input and the repo has
	// no data transformer, so the client sends an ISO string over the wire.
	// `coerce` turns that string into a `Date`, and passes
	// a real `Date` through unchanged for in-process callers.
	from: z.coerce.date().optional(),
	to: z.coerce.date().optional(),
	// Full-text, case-insensitive, substring, matched against `content` OR
	// `targetLabel`. `matchesLogEntryFilter` below and packages/shared's SQL
	// translation must agree on this exact semantics.
	q: z.string().optional(),
})
export type LogEntryFilter = z.infer<typeof logEntryFilterSchema>

// The client-side twin of packages/shared's SQL translation of `logEntryFilterSchema` —
// used to decide whether a live `logEntry.subscribe` event belongs in an
// already-filtered list, without re-deriving the predicate by hand in the UI (the same
// drift `buildVisibilityCondition`'s own comment in log-entry.ts already guards
// against, for visibility). Must agree with the SQL on every edge case this covers:
// a null `level`/`targetType`, `q`'s case-insensitivity, and inclusive `from`/`to`
// bounds.
export function matchesLogEntryFilter(entry: LogEntry, filter: LogEntryFilter): boolean {
	return (
		matchesNullableSet(entry.level, filter.levels, filter.includeNoLevel) &&
		matchesSet(entry.kind, filter.kinds) &&
		matchesNullableSet(entry.targetType, filter.targetTypes, filter.includeNoTarget) &&
		matchesDateRange(logEntryTime(entry), filter.from, filter.to) &&
		matchesText([entry.content, entry.targetLabel], filter.q)
	)
}
