// Map display preferences (basemap choice, name-label toggles) persist
// per device, not per-Operation/per-account. Storage is injected (not read from
// `window.localStorage` directly), same testability precedent as
// route-suggestion-notice.ts.
import { defaultMapStyleId } from './default-map-style'
import { type MapStyleId, isMapStyleId } from './map-styles'
import { MAP_STYLE_URL } from './runtime-config'

const MAP_STYLE_KEY = 'faufil-map-style'
const SHOW_ASSET_LABELS_KEY = 'faufil-map-show-asset-labels'
const SHOW_POI_LABELS_KEY = 'faufil-map-show-poi-labels'
const TRAIL_SMOOTHING_KEY = 'faufil-map-trail-smoothing'
const TRAIL_WINDOW_KEY = 'faufil-map-trail-window'
// Unlike the device-wide keys above, this one IS per-Operation (case 3 of the
// initial-framing priority in initial-map-framing.ts): the camera position a device last
// settled on for an Operation, one key per Operation id. Still per-*device*, not
// per-*utilisateur*: a shared PC hands the next login the previous operator's last view.
// Accepted: fixing it needs the user id threaded into OperationMap for a scenario this
// product doesn't target today, and no other preference here is per-account either.
const LAST_VIEWED_FRAMING_KEY_PREFIX = 'faufil-map-last-viewed-v2-' // v1 may hold Paris

// The map trail's window choices, in minutes so the short (5/15/30 min)
// and long (1h-24h) options share one unit. Default 120 (2h) per the ticket.
// "all" wasn't added: `position.listHistory` takes a required `since` (the
// simpler of the two shapes the ticket offered), so an unbounded option
// would need a separate backend allowance not otherwise needed here.
export const TRAIL_WINDOW_MINUTES = [5, 15, 30, 60, 120, 360, 1440] as const
export type TrailWindowMinutes = (typeof TRAIL_WINDOW_MINUTES)[number]
export const DEFAULT_TRAIL_WINDOW_MINUTES: TrailWindowMinutes = 120

function isTrailWindowMinutes(value: number): value is TrailWindowMinutes {
	return (TRAIL_WINDOW_MINUTES as readonly number[]).includes(value)
}

// e.g. 5 -> "5 min", 60 -> "1 h", 1440 -> "24 h".
export function formatTrailWindowLabel(minutes: TrailWindowMinutes): string {
	return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`
}

// The curated "Lissage" choices, forwarded verbatim as `stepMinutes` to
// `position.listHistory` (server-side decimation, no client-side logic here). 0
// means "Aucun": the server's decimation loop keeps every distinct row when
// `stepMs` is 0, still subject to its own read/keep caps (8000 fetched / 500 kept
// per Asset — TRAIL_FETCH_ROW_CAP_PER_ASSET / MAX_TRAIL_POINTS in position.ts).
export const TRAIL_SMOOTHING_STEP_MINUTES = [0, 0.5, 1, 5, 10, 30] as const
export type TrailSmoothingStepMinutes = (typeof TRAIL_SMOOTHING_STEP_MINUTES)[number]

// "Aucun" (0) by default: at 5, `sampleTrailHistory`'s
// `max(userStepMs, windowMs / MAX_TRAIL_POINTS)` floor never gets a chance to
// bite (2h default window / 500 points = 14.4s, dwarfed by 5min), capping the
// trail at 24 points when 500 are allowed and reading as a coordinate offset in
// the field. An unset device now gets the window-derived floor instead, still
// bounded by MAX_TRAIL_POINTS. A device with an explicit stored value is
// unaffected either way (loadTrailSmoothingStepMinutes only falls back to this
// default when nothing is stored).
export const DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES: TrailSmoothingStepMinutes = 0

function isTrailSmoothingStepMinutes(value: number): value is TrailSmoothingStepMinutes {
	return (TRAIL_SMOOTHING_STEP_MINUTES as readonly number[]).includes(value)
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

// `instanceStyleUrl` decides the default (default-map-style.ts); a stored choice wins.
export function loadMapStyleId(storage: ReadableStorage, instanceStyleUrl = MAP_STYLE_URL) {
	const stored = storage.getItem(MAP_STYLE_KEY)
	return isMapStyleId(stored) ? stored : defaultMapStyleId(instanceStyleUrl)
}

export function persistMapStyleId(storage: WritableStorage, styleId: MapStyleId): void {
	storage.setItem(MAP_STYLE_KEY, styleId)
}

// Both label toggles default to shown — an absent key (first launch, or a device
// that's never touched this setting) must read as "on", not "off": a fresh
// install shows labels.
export function loadShowAssetLabels(storage: ReadableStorage): boolean {
	const stored = storage.getItem(SHOW_ASSET_LABELS_KEY)
	return stored === null ? true : stored === 'true'
}

export function persistShowAssetLabels(storage: WritableStorage, value: boolean): void {
	storage.setItem(SHOW_ASSET_LABELS_KEY, String(value))
}

export function loadShowPoiLabels(storage: ReadableStorage): boolean {
	const stored = storage.getItem(SHOW_POI_LABELS_KEY)
	return stored === null ? true : stored === 'true'
}

export function persistShowPoiLabels(storage: WritableStorage, value: boolean): void {
	storage.setItem(SHOW_POI_LABELS_KEY, String(value))
}

export function loadTrailSmoothingStepMinutes(storage: ReadableStorage): TrailSmoothingStepMinutes {
	const stored = storage.getItem(TRAIL_SMOOTHING_KEY)
	if (stored === null) return DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES
	const parsed = Number(stored)
	return isTrailSmoothingStepMinutes(parsed) ? parsed : DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES
}

export function persistTrailSmoothingStepMinutes(
	storage: WritableStorage,
	value: TrailSmoothingStepMinutes,
): void {
	storage.setItem(TRAIL_SMOOTHING_KEY, String(value))
}

export function loadTrailWindowMinutes(storage: ReadableStorage): TrailWindowMinutes {
	const stored = storage.getItem(TRAIL_WINDOW_KEY)
	if (stored === null) return DEFAULT_TRAIL_WINDOW_MINUTES
	const parsed = Number(stored)
	return isTrailWindowMinutes(parsed) ? parsed : DEFAULT_TRAIL_WINDOW_MINUTES
}

export function persistTrailWindowMinutes(
	storage: WritableStorage,
	value: TrailWindowMinutes,
): void {
	storage.setItem(TRAIL_WINDOW_KEY, String(value))
}

export interface LastViewedFraming {
	lat: number
	lon: number
	zoom: number
}

export function loadLastViewedFraming(
	storage: ReadableStorage,
	operationId: string,
): LastViewedFraming | null {
	const stored = storage.getItem(`${LAST_VIEWED_FRAMING_KEY_PREFIX}${operationId}`)
	if (stored === null) return null
	try {
		const parsed: unknown = JSON.parse(stored)
		if (
			typeof parsed === 'object' &&
			parsed !== null &&
			typeof (parsed as LastViewedFraming).lat === 'number' &&
			typeof (parsed as LastViewedFraming).lon === 'number' &&
			typeof (parsed as LastViewedFraming).zoom === 'number'
		) {
			const { lat, lon, zoom } = parsed as LastViewedFraming
			return { lat, lon, zoom }
		}
	} catch {
		// Corrupted/foreign value under this key — treat as "nothing stored",
		// same fallback-on-bad-data precedent as the other loadX functions above.
	}
	return null
}

export function persistLastViewedFraming(
	storage: WritableStorage,
	operationId: string,
	framing: LastViewedFraming,
): void {
	storage.setItem(`${LAST_VIEWED_FRAMING_KEY_PREFIX}${operationId}`, JSON.stringify(framing))
}
