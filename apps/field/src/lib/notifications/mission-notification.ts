// The sole decision seam for the persistent mission/status notification.
// A pure function (no React, no i18n, no native access) turning the caller's
// mission context + latest GPS fix into a presentation-agnostic view: which
// variant, the progress %, whether we've arrived, and where a tap should go.
// The foreground hook and the headless task both feed it and both render its
// output the same way, so their notification behavior can never diverge — and
// this is the layer worth testing exhaustively.

import { ARRIVAL_PROXIMITY_METERS, haversineDistanceMeters } from '../geo'

// The fixed id each update replaces (index.ts), also how foreground-notice.ts tells it apart.
export const MISSION_NOTIFICATION_ID = 'mission-status'

// Mirrors `field.missionContext`'s wire output (packages/shared/src/routers/
// field.ts). Redeclared here rather than imported from the router types so this
// pure module carries no dependency on the server package's surface.
export interface MissionContext {
	// Which Operation the user is transmitting on. Carried in the context, so
	// the headless/offline path reads it from the already-persisted blob rather than
	// disappearing when the network does.
	operationName: string | null
	// Nullable override: null = "not customized" (resolved per
	// locale via `code`), non-null = verbatim (see resolveAssetStatusLabel).
	assetStatus: { label: string | null; code: string | null } | null
	destination: {
		poiName: string
		// The progress bar's fixed reference. Null until a position was
		// known at assign time — the POI then shows without a bar.
		initialDistanceMeters: number | null
		lat: number
		lon: number
	} | null
}

export interface MissionNotificationView {
	// `none` when there's nothing to show (no active Assignment) — the render
	// layer tears the notification down. `status-only` when assigned but no POI
	// (title = status). `mission` when a POI is assigned (title = POI name, status
	// folded into the body). Keeping "should this notification exist at all" in
	// this one output is what lets every call site render uniformly, rather than
	// re-deriving the teardown condition itself.
	variant: 'none' | 'status-only' | 'mission'
	// Raw status (label + stable code) — the display layer resolves the code to
	// an i18n string via `resolveAssetStatusLabel`, so this stays translation-free.
	// Null when the caller holds no active Assignment.
	status: { label: string | null; code: string | null } | null
	poiName: string | null
	// Live crow-flies distance to the destination, or null with no POI / no fix yet.
	distanceMeters: number | null
	// 0–100 integer, or null when there's no reference distance or no fix yet
	// (the POI shows without a bar). Forced to 100 on local arrival.
	progressPercent: number | null
	// True once within ARRIVAL_PROXIMITY_METERS — lets the device reflect arrival
	// without waiting for the server (the POI Assignment then ends server-side,
	// and the next context refresh drops `destination` to null).
	arrivedLocally: boolean
	// Where a tap on the notification navigates: mission → Map (route), status
	// → Me (status selector). Consumed via the notification's `data.target`.
	target: 'Map' | 'Me'
	// Last successful position report (ms). Drives both the Android chronometer and,
	// the absolute "Transmis HH:MM" line — or null when nothing has been
	// reported yet.
	lastReportedAtMs: number | null
	// The Operation's name, for the notification's identity line.
	operationName: string | null
}

// The indefinite Pause. While it holds, position is not sent at all.
// And, since this ticket, not even *acquired*: the location
// provider's `pauseAcquisition()` stops the SDK outright. `buildMissionNotification`
// below uses this to tear the notification down rather than relabel it — see décision 2.
function isPaused(status: { code: string | null } | null): boolean {
	return status?.code === 'unavailable'
}

// What a single render of the ongoing notification actually puts on
// screen, after i18n and distance formatting. Comparing at this level (rather
// than on the raw `MissionNotificationView`) is what makes the cadence decision
// below exact: two GPS fixes 3 m apart produce different `distanceMeters` but the
// same "1,2 km" body, and re-pushing for that is invisible to the user and audible
// on iOS.
export interface MissionNotificationPayload {
	title: string
	body: string
	// Drives the Android progress bar; null when there's no reference distance.
	progressPercent: number | null
	// The Android chronometer's base ("transmis il y a X"). See `rendersChronometer`.
	lastReportedAtMs: number | null
	target: 'Map' | 'Me'
}

// The cadence gate. `useMissionNotification` re-runs on every GPS fix (its
// effect depends on `lastReading`/`lastReportedAt`), on a 15 s poll, and on every
// realtime event that could touch the mission — and each run used to re-display the
// notification unconditionally. On Android that was merely wasteful (`onlyAlertOnce`
// plus a LOW-importance channel kept it silent); on iOS, where no such setting
// exists, every one of those was a sounding banner. So: only push when the user
// would actually see something different.
//
// `rendersChronometer` is the one platform-dependent input. `showChronometer` and
// its `timestamp` live in the provider's `android` block, so on iOS a moved
// last-report time changes nothing on screen and must not trigger a push; on
// Android it re-bases a chronometer the user is watching count up, so it must.
export function shouldRedisplayMissionNotification(
	previous: MissionNotificationPayload | null,
	next: MissionNotificationPayload,
	options: { rendersChronometer: boolean },
): boolean {
	if (previous === null) return true
	if (
		previous.title !== next.title ||
		previous.body !== next.body ||
		previous.progressPercent !== next.progressPercent ||
		previous.target !== next.target
	) {
		return true
	}
	return options.rendersChronometer && previous.lastReportedAtMs !== next.lastReportedAtMs
}

function clampPercent(value: number): number {
	if (value < 0) return 0
	if (value > 100) return 100
	return Math.round(value)
}

export function buildMissionNotification(
	context: MissionContext,
	// Latest GPS fix, or null before the first one lands. Only lat/lon are read.
	reading: { lat: number; lon: number } | null,
	lastReportedAt: Date | null,
): MissionNotificationView {
	const status = context.assetStatus
	const lastReportedAtMs = lastReportedAt ? lastReportedAt.getTime() : null
	const destination = context.destination
	const operationName = context.operationName

	// The invariant: a tracking notification is visible iff
	// the device is acquiring positions. A Pause now stops acquisition outright (see
	// `isPaused`'s own comment above), so there is nothing left to honestly show — this
	// tears the notification down (`variant: 'none'`, the render layer's own teardown
	// signal) rather than relabelling it "not transmitting", which used to leave a
	// notification on screen for a GPS that had genuinely stopped. Checked before
	// `destination` so a Pause wins even mid-mission, with a POI still assigned.
	// `out_of_service` is untouched: it excludes the Moyen from dispatch but never cuts
	// position, so its notification stays exactly as before.
	if (isPaused(status)) {
		return {
			variant: 'none',
			status,
			poiName: null,
			distanceMeters: null,
			progressPercent: null,
			arrivedLocally: false,
			target: 'Me',
			lastReportedAtMs,
			operationName,
		}
	}

	if (!destination) {
		return {
			// Nothing to show without at least a status (i.e. no active Assignment) —
			// the render layer cancels the notification on this variant.
			variant: status ? 'status-only' : 'none',
			status,
			poiName: null,
			distanceMeters: null,
			progressPercent: null,
			arrivedLocally: false,
			target: 'Me',
			lastReportedAtMs,
			operationName,
		}
	}

	const distanceMeters = reading
		? haversineDistanceMeters(reading, { lat: destination.lat, lon: destination.lon })
		: null
	const arrivedLocally = distanceMeters !== null && distanceMeters < ARRIVAL_PROXIMITY_METERS

	let progressPercent: number | null
	if (arrivedLocally) {
		progressPercent = 100
	} else if (
		destination.initialDistanceMeters !== null &&
		destination.initialDistanceMeters > 0 &&
		distanceMeters !== null
	) {
		progressPercent = clampPercent((1 - distanceMeters / destination.initialDistanceMeters) * 100)
	} else {
		progressPercent = null
	}

	return {
		variant: 'mission',
		status,
		poiName: destination.poiName,
		distanceMeters,
		progressPercent,
		arrivedLocally,
		target: 'Map',
		lastReportedAtMs,
		operationName,
	}
}
