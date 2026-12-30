// The App Terrain persistent notification's data source. Deliberately its
// own router, NOT an extension of `position.report`'s response: that procedure is
// slated to become a generic multi-tracker injection channel (Meshtastic,
// external API, an Organization Tracker with no User/Assignment), so a mobile-app
// mission context has no business riding on its contract.
//
// `protectedProcedure` + self-scoping by `assignments.userId = caller`, exactly like
// `assignment.myCurrent`/`poiAssignment.myCurrent`: a caller only ever reads their
// own mission context. An explicit `requireOperationMembership` floor sits on
// top — the self-scoping alone left `operationName` (and, in principle,
// `appLockDelaySeconds`) readable for any operationId an arbitrary logged-in caller
// cared to guess, even with no relationship to that Operation at all.
import {
	and,
	assetStatusDefinitions,
	assets,
	assignments,
	db,
	eq,
	isNull,
	operations,
	organizations,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import type { FieldDeviceEventCode } from '@faufil/domain'
import {
	assetStatusCodeSchema,
	fieldDeviceEventCodeSchema,
	teamSmsContact,
	teamSmsContactSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { missionMeshcore } from '../meshcore/channel'
import { meshcoreMissionContextSchema } from '../meshcore/schemas'
import { resolveReportTarget } from '../position-report'
import { encodedSmsRecordKey } from '../sms-record-key'
import { logSystemEvent } from '../system-journal'
import { teamSmsColumns } from '../team-sms-columns'
import { protectedProcedure, router } from '../trpc'
import {
	activeAlertsSchema,
	activeSoloOutingSchema,
	fetchActiveAlerts,
	fetchActiveSoloOuting,
} from './field-active-alerts'

// The telemetry a device event may carry. Declared as a schema (rather than a
// hand-written interface beside it) so the wire contract and the type the formatter
// reads are the same object — the two drifted apart on the first pass, the interface
// admitting `null`s the input never produces.
const deviceEventLocationSchema = z.object({
	lat: z.number(),
	lon: z.number(),
	accuracy: z.number().optional(),
	batteryLevel: z.number().optional(),
	capturedAt: z.coerce.date().optional(),
})
export type DeviceEventLocation = z.infer<typeof deviceEventLocationSchema>

// A readable GPS/battery summary, e.g. `(45.76258, 4.84369 • ±15 m • bat. 82%)`.
// Every part is optional because the SDK's own "unavailable" sentinels are already
// filtered upstream (`sdkSensorValueOrNull`), leaving genuine absence rather than -1.
function formatTelemetrySummary(location: DeviceEventLocation): string {
	const parts = [`${location.lat.toFixed(5)}, ${location.lon.toFixed(5)}`]
	if (location.accuracy != null) parts.push(`±${Math.round(location.accuracy)} m`)
	// `!= null`, not a truthiness test: 0% is a real — and the most interesting —
	// battery reading.
	if (location.batteryLevel != null) parts.push(`bat. ${location.batteryLevel}%`)
	return `(${parts.join(' • ')})`
}

// The Journal is read by operators in French (like every other `system` entry's
// `content` — see `asset.ts`'s own emissions), so the text is built here rather than
// keyed for client-side translation. The switch is exhaustive over
// `FieldDeviceEventCode` with no `default`, so adding a code fails to compile until it
// has a sentence.
export function formatDeviceEventDescription(
	code: FieldDeviceEventCode,
	location?: DeviceEventLocation,
): string {
	const telemetry = location ? ` ${formatTelemetrySummary(location)}` : ''
	switch (code) {
		case 'FIELD_DEVICE_HEARTBEAT':
			return `Battement de suivi en arrière-plan${telemetry}`
		case 'FIELD_MOTION_STARTED':
			return `Début de déplacement détecté (passage en suivi actif)${telemetry}`
		case 'FIELD_MOTION_STOPPED':
			return `Arrêt prolongé détecté (passage en veille stationnaire)${telemetry}`
		case 'FIELD_CONNECTIVITY_LOST':
			return `Perte de connectivité réseau sur le terminal${telemetry}`
		case 'FIELD_CONNECTIVITY_RESTORED':
			return `Connectivité réseau rétablie${telemetry}`
	}
}

export const fieldRouter = router({
	missionContext: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.object({
				// The Operation's own name, for the persistent notification. Null only if
				// the Operation vanished after the membership check. It rides in this context
				// so the headless/offline path gets it from the already-persisted blob.
				operationName: z.string().nullable(),
				// `null` without an active Assignment: the notification shows only "tracking active".
				assetStatus: z
					.object({
						// Nullable override: null = "not customized" (the
						// client resolves `assets.statusDefaults.<code>` per locale), non-null
						// = verbatim and authoritative over the `code` translation.
						label: z.string().nullable(),
						code: assetStatusCodeSchema.nullable(),
					})
					.nullable(),
				// `null` when the caller's Asset has no active POI Assignment — the
				// notification then shows status only, no destination/progress bar.
				destination: z
					.object({
						poiName: z.string(),
						// The progress bar's fixed reference — the client computes
						// `1 − liveHaversine / initialDistanceMeters` locally. Null until a
						// position was known at assign time; the client shows the POI name
						// without a bar in that case.
						initialDistanceMeters: z.number().nullable(),
						lat: z.number(),
						lon: z.number(),
					})
					.nullable(),
				// The App Lock Politique
				// d'Organisation, resolved from the caller's Operation Member row
				// (never a dedicated call, so the phone learns a policy change on the
				// same poll it already makes). `null` = disabled — including when the
				// caller holds no Operation Member row at all.
				appLockDelaySeconds: z.number().int().nullable(),
				// See field-active-alerts.ts.
				activeAlerts: activeAlertsSchema,
				// The caller's active Sortie en solo, if any.
				soloOuting: activeSoloOutingSchema,
				teamSms: teamSmsContactSchema,
				teammateSms: z.boolean(), // « SMS entre équipiers » is on
				smsRecordKey: z.string().nullable(), // Signs her records, while SMS are on
				meshcore: meshcoreMissionContextSchema.nullable(), // The beacon channel, see channel.ts
			}),
		)
		.query(async ({ ctx, input }) => {
			const membership = await requireOperationMembership(ctx.session, input.operationId)

			const [own] = await db
				.select({
					assetId: assignments.assetId,
					statusLabel: assetStatusDefinitions.label,
					statusCode: assetStatusDefinitions.code,
				})
				.from(assignments)
				.innerJoin(assets, eq(assets.id, assignments.assetId))
				.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						eq(assignments.userId, ctx.session.user.id),
						isNull(assignments.endedAt),
					),
				)
			const [operation] = await db
				.select({ name: operations.name, teamSms: teamSmsColumns })
				.from(operations)
				.where(eq(operations.id, input.operationId))
			const operationName = operation?.name ?? null
			const teamSms = teamSmsContact(operation?.teamSms)
			const teammateSms = operation?.teamSms.teammatesEnabled ?? false
			const smsRecordKey =
				teamSms || teammateSms ? encodedSmsRecordKey(input.operationId, ctx.session.user.id) : null
			const meshcore = await missionMeshcore(ctx, input.operationId, own !== undefined)
			const sms = { teamSms, teammateSms, smsRecordKey, meshcore }

			// From the caller's Operation Member row, not
			// her Assignment, so the lock reaches her before she holds an Asset. A null
			// `organizationId` (an Observer without Organization) means disabled.
			let appLockDelaySeconds: number | null = null
			if (membership.organizationId) {
				const [org] = await db
					.select({ appLockDelaySeconds: organizations.appLockDelaySeconds })
					.from(organizations)
					.where(eq(organizations.id, membership.organizationId))
				appLockDelaySeconds = org?.appLockDelaySeconds ?? null
			}

			if (!own) {
				const none = { assetStatus: null, destination: null, activeAlerts: [], soloOuting: null }
				return { operationName, ...none, appLockDelaySeconds, ...sms }
			}

			const assetStatus = { label: own.statusLabel, code: own.statusCode }

			// POI-destined dispatches only — the inner join against `pointsOfInterest`
			// excludes a polymorphic `targetAssetId` destination, same narrowing
			// `poiAssignment.myCurrent` already relies on. `pointsOfInterest.lat/lon` are
			// nullable at the schema level; a row with either null is treated as "no
			// usable destination" rather than surfaced without coordinates.
			const [row] = await db
				.select({
					poiName: pointsOfInterest.name,
					initialDistanceMeters: poiAssignments.initialDistanceMeters,
					lat: pointsOfInterest.lat,
					lon: pointsOfInterest.lon,
				})
				.from(poiAssignments)
				.innerJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
				.where(and(eq(poiAssignments.assetId, own.assetId), isNull(poiAssignments.endedAt)))

			const destination =
				row && row.lat !== null && row.lon !== null
					? {
							poiName: row.poiName,
							initialDistanceMeters: row.initialDistanceMeters,
							lat: row.lat,
							lon: row.lon,
						}
					: null

			const activeAlerts = await fetchActiveAlerts(own.assetId)

			const soloOuting = await fetchActiveSoloOuting(ctx.session.user.id, input.operationId)
			return {
				operationName,
				assetStatus,
				destination,
				appLockDelaySeconds,
				activeAlerts,
				soloOuting,
				...sms,
			}
		}),
	// The App Terrain device reporting on its own tracking lifecycle — a Journal entry
	// on a heartbeat tick, a motion-state transition, or a connectivity change.
	//
	// Gated by `resolveReportTarget`, the SAME resolver `position.report` uses, rather
	// than a private assignment lookup. That is deliberate on two counts:
	//
	//  - Authorization. `protectedProcedure` alone only proves "logged in"; the
	//    `operationId` comes from the client. Without an active-Assignment check any
	//    authenticated account could write entries into any Operation's immutable
	//    Journal by guessing a uuid.
	//  - Pause. A Moyen marked `unavailable` must leave no trace, and these
	//    entries carry coordinates in their text. Sharing the resolver means Pause is
	//    decided in one place for every device-originated write, not re-implemented
	//    here and left to drift.
	reportDeviceEvent: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				code: fieldDeviceEventCodeSchema,
				location: deviceEventLocationSchema.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const target = await resolveReportTarget(ctx.session.user.id, input.operationId)
			// Not an error the device can act on, and it must not retry: a Pause is a
			// deliberate state, and "no Assignment here" means this operation simply isn't
			// the caller's to write to. Both end as a silent no-op.
			if (target.outcome !== 'accepted') return

			const [asset] = await db
				.select({ name: assets.name })
				.from(assets)
				.where(eq(assets.id, target.assetId))

			await logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: input.code,
				description: formatDeviceEventDescription(input.code, input.location),
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: target.assetId,
				targetLabel: asset?.name,
			})
		}),
})
