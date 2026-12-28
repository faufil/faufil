import { z } from 'zod'

import {
	soloCheckInIntervalMinutesSchema,
	soloGraceMinutesSchema,
	soloNoMovementMinutesSchema,
	soloSignalLostMinutesSchema,
} from './solo-outing'
import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'
import { requireUpdateFields } from './update-input'

// CONTEXT.md — Operation: temporal/geographic container of a deployment.
export const operationStatusSchema = z.enum(['PREPARING', 'ACTIVE', 'CLOSED'])
export type OperationStatus = z.infer<typeof operationStatusSchema>

export const operationTypeSchema = z.enum(['REAL', 'TRAINING'])
export type OperationType = z.infer<typeof operationTypeSchema>

// anti-error guards on the Périmètre's extent, not product
// limits: the contract only refuses the absurd (a rectangle that slipped while
// drawing), the real bounds belong to each downstream consumer, which don't
// tolerate the same thing (a tile pack, OFFLINE_PACK_TILE_COUNT_LIMIT in
// apps/field's offline-map-pack.ts, breaks well before an OSM extract does).
// MAX is meant to be raised without debate the day a legitimate Operation
// needs it; MIN defends no product decision either — both are just "clearly
// not a real Operation".
//
// Expressed in raw degrees, not meters/km, like FRAMING_MIN_MARGIN_DEG below
// in geo.ts: a degree of longitude shrinks toward the poles (~111km at the
// equator, ~19km at 80°N) while a degree of latitude stays ~111km everywhere,
// so a fixed-degree bound is more permissive near the equator and stricter
// near the poles on the west/east span specifically. Acceptable for a guard
// that only needs to catch the manifestly wrong — but the comment has to say
// so, rather than let the numbers look like a kilometer bound.
//
// Exported so `check-perimeter-guard-violations.ts` (apps/api/scripts) can
// check already-stored rows against the exact same numbers, rather than a
// copy that could drift.
export const PERIMETER_MAX_SPAN_DEGREES = 20
export const PERIMETER_MIN_SPAN_DEGREES = 0.02

// The one place the west/east and south/north spans get computed — reused by
// both guards below and by `check-perimeter-guard-violations.ts`, so the "how
// big is this rectangle" arithmetic can't drift between the write-time
// contract and the read-only audit of already-stored rows.
export function getPerimeterSpanDegrees(perimeter: {
	west: number
	south: number
	east: number
	north: number
}): { lonSpanDegrees: number; latSpanDegrees: number } {
	return {
		lonSpanDegrees: perimeter.east - perimeter.west,
		latSpanDegrees: perimeter.north - perimeter.south,
	}
}

// The declared Périmètre: a rectangle an Operation Admin poses
// over the terrain this Operation covers, feeding the offline tile pack
// and the OSM extract/ORS graph. All four bounds travel together — there
// is no "half a rectangle" — so this is one nested object rather than four
// separate optional fields, both here and on the update input below.
// Deliberately not derived from live Moyen/POI positions like the Cadrage
// (`computeMapFraming`, packages/domain/src/geo.ts).
export const operationPerimeterSchema = z
	.object({
		west: z.number().min(-180).max(180),
		south: z.number().min(-90).max(90),
		east: z.number().min(-180).max(180),
		north: z.number().min(-90).max(90),
	})
	.refine((perimeter) => perimeter.west < perimeter.east, {
		message: 'west must be less than east',
		path: ['east'],
	})
	.refine((perimeter) => perimeter.south < perimeter.north, {
		message: 'south must be less than north',
		path: ['north'],
	})
	// superRefine (not refine, like the two checks above) so a violation on the
	// west/east axis and one on the south/north axis are reported as two
	// distinct issues, each pointing at its own field — same as the west<east
	// and south<north checks above, rather than one generic "either axis" error.
	.superRefine((perimeter, ctx) => {
		const { lonSpanDegrees, latSpanDegrees } = getPerimeterSpanDegrees(perimeter)
		if (lonSpanDegrees > PERIMETER_MAX_SPAN_DEGREES) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['east'],
				message: `west/east span must not exceed ${PERIMETER_MAX_SPAN_DEGREES}° — this looks like a continental-scale rectangle, not an Operation's terrain`,
			})
		}
		if (latSpanDegrees > PERIMETER_MAX_SPAN_DEGREES) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['north'],
				message: `south/north span must not exceed ${PERIMETER_MAX_SPAN_DEGREES}° — this looks like a continental-scale rectangle, not an Operation's terrain`,
			})
		}
	})
	.superRefine((perimeter, ctx) => {
		const { lonSpanDegrees, latSpanDegrees } = getPerimeterSpanDegrees(perimeter)
		if (lonSpanDegrees < PERIMETER_MIN_SPAN_DEGREES) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['east'],
				message: `west/east span must be at least ${PERIMETER_MIN_SPAN_DEGREES}° — too small for any consumer (empty OSM extract, a handful of tiles)`,
			})
		}
		if (latSpanDegrees < PERIMETER_MIN_SPAN_DEGREES) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['north'],
				message: `south/north span must be at least ${PERIMETER_MIN_SPAN_DEGREES}° — too small for any consumer (empty OSM extract, a handful of tiles)`,
			})
		}
	})
export type OperationPerimeter = z.infer<typeof operationPerimeterSchema>

export const operationSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
	// null: owning Organization was dissolved — read-only on global settings
	// until a platform admin reassigns.
	owningOrganizationId: z.string().uuid().nullable(),
	pendingOwnerOrganizationId: z.string().uuid().nullable(),
	status: operationStatusSchema,
	type: operationTypeSchema,
	// "Changement de moyen en libre-service" (§4): a Member/Observateur
	// may open an Asset Change Request for their own Assignment without going
	// through an Éditeur/Admin, when this is on (the default). Toggled from
	// the same Operation Info card as name/status (operation.update), not a
	// separate mutation.
	selfServiceAssetChangeEnabled: z.boolean(),
	// Was `upstreamMessagingEnabled`; renamed to say what it
	// does post-unification: cuts the field's write door on the unified Message
	// model, leaving the channel strictly descending. Same pattern as
	// selfServiceAssetChangeEnabled.
	fieldRepliesEnabled: z.boolean(),
	// Le bouton SOS de l'App Terrain ; activé par défaut.
	sosEnabled: z.boolean(),
	// La Sortie en solo (désactivée par défaut) et ses défauts, copiés
	// sur chaque Sortie au démarrage ; le seuil de batterie faible.
	soloOutingEnabled: z.boolean(),
	soloCheckInIntervalMinutes: z.number().int(),
	soloGraceMinutes: z.number().int(),
	soloSignalLostMinutes: z.number().int(),
	// L'immobilité (désactivée par défaut) et son délai.
	soloNoMovementEnabled: z.boolean(),
	soloNoMovementMinutes: z.number().int(),
	batteryLowThresholdPercent: z.number().int(),
	// Gates poi.create's field (Membre+) self-service door,
	// same pattern as the toggles above.
	fieldPoiCreationEnabled: z.boolean(),
	// Gates poiAssignment.assign's field (Membre+) self-service
	// door, same pattern as the toggles above. Independent of the separate
	// field-POI-creation toggle.
	fieldPoiSelfAssignmentEnabled: z.boolean(),
	// Lets a Moyen's crew reorder its own Tournée. Off by default.
	fieldTourReorderEnabled: z.boolean(),
	// Leaving a reached POI moves the Moyen on to its next planned POI.
	tourAutoAdvanceEnabled: z.boolean(),
	// Radius (metres) of the avoidance circle drawn around each active
	// `dangerous` POI and fed to routing's `avoid_polygons`. Per-Operation, unlike
	// the in-code deviation thresholds; 0 disables it.
	dangerousPoiAvoidanceRadiusMeters: z.number().int(),
	// Null until an Operation Admin declares one; never inferred.
	perimeter: operationPerimeterSchema.nullable(),
	// Set once, the first time `status` transitions to ACTIVE
	// (operation.update); null while still PREPARING. Source for App
	// Terrain's Operation picker "elapsed since start" display.
	activatedAt: z.date().nullable(),
	// Heure à laquelle l'Opération se clôt seule ; null = pas de fin
	// prévue. Posée à l'ouverture pour une Organisation `TRIAL` (activatedAt + 24 h).
	plannedEndAt: z.date().nullable(),
	// Set the first time `status` transitions to CLOSED
	// (operation.update); reset to null if later reopened, so a
	// reopen-then-reclose restamps it on the second closure instead of
	// anchoring the retention window to the first. Anchor for the History
	// retention window (owning Organization's `retentionWindowDays`) the
	// automatic anonymization sweep reads.
	closedAt: z.date().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Operation = z.infer<typeof operationSchema>

export const createOperationInputSchema = z.object({
	name: z.string().trim().min(1).max(MAX_SHORT_TEXT_LENGTH),
	owningOrganizationId: z.string().uuid(),
	type: operationTypeSchema,
	// Translated client-side (i18n has no server-side counterpart yet — see
	// packages/i18n's `teams.defaultName`); falls back to an untranslated
	// default server-side for callers that don't pass one (e.g. tests, API use).
	defaultTeamName: z.string().min(1).optional(),
	// The old `defaultAssetStatusLabels` create-time override is
	// retired: an Operation's status vocabulary now comes wholesale from the owning
	// Organization's asset_status_templates (copied in operation.create), which is
	// the single place that vocabulary is defined.
})
export type CreateOperationInput = z.infer<typeof createOperationInputSchema>

export const updateOperationInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().trim().min(1).max(MAX_SHORT_TEXT_LENGTH).optional(),
		status: operationStatusSchema.optional(),
		selfServiceAssetChangeEnabled: z.boolean().optional(),
		fieldRepliesEnabled: z.boolean().optional(),
		sosEnabled: z.boolean().optional(),
		soloOutingEnabled: z.boolean().optional(),
		soloCheckInIntervalMinutes: soloCheckInIntervalMinutesSchema.optional(),
		soloGraceMinutes: soloGraceMinutesSchema.optional(),
		soloSignalLostMinutes: soloSignalLostMinutesSchema.optional(),
		soloNoMovementEnabled: z.boolean().optional(),
		soloNoMovementMinutes: soloNoMovementMinutesSchema.optional(),
		batteryLowThresholdPercent: z.number().int().min(1).max(99).optional(),
		fieldPoiCreationEnabled: z.boolean().optional(),
		fieldPoiSelfAssignmentEnabled: z.boolean().optional(),
		fieldTourReorderEnabled: z.boolean().optional(),
		tourAutoAdvanceEnabled: z.boolean().optional(),
		// Metres; 0 disables the dangerous-POI avoidance circle. Bounded to a sane
		// range (a 20km circle is already far larger than any single Operation).
		dangerousPoiAvoidanceRadiusMeters: z.number().int().min(0).max(20_000).optional(),
		// Omitted: leave the Périmètre untouched. `null`: clear it. An
		// object: set/replace it wholesale (never a partial-bounds update). Rejected by
		// operation.update when the Operation is CLOSED.
		perimeter: operationPerimeterSchema.nullable().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateOperationInput = z.infer<typeof updateOperationInputSchema>

// Participating Organization, as shown on an Operation summary card —
// `isOwner` marks the one Organization matching `owningOrganizationId`.
export const operationOrganizationSummarySchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	// Short code, e.g. "VR" for "Valley Rescue" — reused as avatar-block initials
	// wherever a logo isn't set (apps/command's OrgHeaderSummary/OrgSidebarNav
	// precedent, apps/field's Operation picker row).
	tag: z.string(),
	logoUrl: z.string().nullable(),
	isOwner: z.boolean(),
})
export type OperationOrganizationSummary = z.infer<typeof operationOrganizationSummarySchema>

// List-view stats attached to an Operation row (organizations.list/my-operations
// cards) — computed at query time, not stored.
export const operationStatsSchema = z.object({
	organizations: z.array(operationOrganizationSummarySchema),
	assetCount: z.number().int().nonnegative(),
	memberCount: z.number().int().nonnegative(),
})
export type OperationStats = z.infer<typeof operationStatsSchema>
