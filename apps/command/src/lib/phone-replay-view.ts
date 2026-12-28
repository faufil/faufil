// Pure helpers behind the Suivis list and the replay of a Suivi: duration
// wording, the sending band, the map's coloured track. The server sends
// dates as ISO strings (no tRPC transformer), so everything here works on milliseconds.
import {
	INSTANTANEOUS_FRAME_MAX_LAG_SECONDS,
	REPLAY_GAP_MS,
	haversineDistanceMeters,
} from '@faufil/domain'

import { NETWORK_COLORS, type PhoneState } from './phone-replay-measures'

type Translate = (key: string, options?: Record<string, unknown>) => string
type Instant = Date | string

const ms = (value: Instant) => new Date(value).getTime()
const pad = (value: number) => String(value).padStart(2, '0')

// « moins de 1 s », « 42 s », « 3 min 05 s », « 36 min », « 4 h 10 ».
export function formatReplayDuration(t: Translate, seconds: number): string {
	const key = 'instanceAdmin.replay.duration'
	const whole = Math.round(seconds)
	if (seconds < 1) return t(`${key}.lessThanSecond`)
	if (whole < 60) return t(`${key}.seconds`, { s: whole })
	if (whole < 3600) {
		const m = Math.floor(whole / 60)
		const s = whole % 60
		return s === 0 ? t(`${key}.minutes`, { m }) : t(`${key}.minutesSeconds`, { m, s: pad(s) })
	}
	const totalMinutes = Math.floor(whole / 60)
	return t(`${key}.hours`, { h: Math.floor(totalMinutes / 60), m: pad(totalMinutes % 60) })
}

/** The replay address of a Suivi. One more second at the end: a one-point Suivi stays valid. */
export function trackingSessionInterval(session: { startedAt: Instant; endedAt: Instant }) {
	return {
		from: new Date(ms(session.startedAt)).toISOString(),
		to: new Date(ms(session.endedAt) + 1000).toISOString(),
	}
}

export type BandKind = 'live' | 'late' | 'none' | 'paused'

/** Each band as a share of the Suivi, in percent, for the « Envoi » bar of the list. */
export function bandSegments(
	bands: readonly { kind: BandKind; from: Instant; to: Instant }[],
	startedAt: Instant,
	endedAt: Instant,
): { kind: BandKind; widthPercent: number }[] {
	const span = ms(endedAt) - ms(startedAt)
	if (span <= 0) return []
	return bands.map((band) => ({
		kind: band.kind,
		widthPercent: ((ms(band.to) - ms(band.from)) / span) * 100,
	}))
}

export interface ReplayViewPoint {
	lat: number
	lon: number
	accuracy: number
	speed: number | null
	heading: number | null
	batteryLevel: number | null
	capturedAt: number
	receivedAt: number
	lagSeconds: number
	/** The phone's measures when the point was taken, when there are any. */
	phone?: PhoneState
}

export function toReplayViewPoints(
	points: readonly (Omit<ReplayViewPoint, 'capturedAt' | 'receivedAt'> & {
		capturedAt: Instant
		receivedAt: Instant
	})[],
): ReplayViewPoint[] {
	return points.map((point) => ({
		...point,
		capturedAt: ms(point.capturedAt),
		receivedAt: ms(point.receivedAt),
	}))
}

export function trackDistanceMeters(points: readonly ReplayViewPoint[]): number {
	let total = 0
	for (let i = 1; i < points.length; i++) {
		total += haversineDistanceMeters(points[i - 1] as ReplayViewPoint, points[i] as ReplayViewPoint)
	}
	return total
}

export function medianLagSeconds(points: readonly ReplayViewPoint[]): number | null {
	if (points.length === 0) return null
	const sorted = points.map((point) => point.lagSeconds).sort((a, b) => a - b)
	const middle = Math.floor(sorted.length / 2)
	return sorted.length % 2 === 1
		? (sorted[middle] as number)
		: ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2
}

/** Index of the point captured closest to `at`. Points are sorted by capture time. */
export function nearestPointIndex(points: readonly ReplayViewPoint[], at: number): number {
	let low = 0
	let high = points.length - 1
	while (low < high) {
		const mid = Math.floor((low + high) / 2)
		if ((points[mid] as ReplayViewPoint).capturedAt < at) low = mid + 1
		else high = mid
	}
	const before = points[low - 1]
	const after = points[low]
	if (before && (!after || at - before.capturedAt <= after.capturedAt - at)) return low - 1
	return low
}

export const REPLAY_COLOR_MODES = ['sending', 'network', 'battery', 'accuracy'] as const
export type ReplayColorMode = (typeof REPLAY_COLOR_MODES)[number]

// Mockup colours (docs/design-refs/2601-rejeu-suivi). MapLibre paint cannot read CSS
// variables, so these are fixed values, readable on every basemap.
export const SENDING_COLORS = { live: '#2a78d6', late: '#d9591f', none: '#3a3531' } as const
export const UNKNOWN_COLOR = '#8a8580'

/** Steps from good to bad: the legend reads them in this order. */
export const SCALE_STEPS = {
	battery: [
		{ min: 80, color: '#1f7a63' },
		{ min: 50, color: '#6b9a3a' },
		{ min: 20, color: '#c9861f' },
		{ min: 0, color: '#c0392b' },
	],
	accuracy: [
		{ max: 10, color: '#1f7a63' },
		{ max: 25, color: '#6b9a3a' },
		{ max: 50, color: '#c9861f' },
		{ max: Number.POSITIVE_INFINITY, color: '#c0392b' },
	],
} as const

export function pointColor(mode: ReplayColorMode, point: ReplayViewPoint): string {
	if (mode === 'sending') {
		return point.lagSeconds <= INSTANTANEOUS_FRAME_MAX_LAG_SECONDS
			? SENDING_COLORS.live
			: SENDING_COLORS.late
	}
	if (mode === 'network') return NETWORK_COLORS[point.phone?.network ?? '']?.fill ?? UNKNOWN_COLOR
	if (mode === 'battery') {
		const level = point.batteryLevel
		if (level === null) return UNKNOWN_COLOR
		return SCALE_STEPS.battery.find((step) => level >= step.min)?.color ?? UNKNOWN_COLOR
	}
	return SCALE_STEPS.accuracy.find((step) => point.accuracy <= step.max)?.color ?? UNKNOWN_COLOR
}

type LineFeature = {
	type: 'Feature'
	properties: { color: string; gap: boolean }
	geometry: { type: 'LineString'; coordinates: [number, number][] }
}

/**
 * The track as runs of one colour. A stretch of more than 3 minutes without a point is a
 * line of its own, flagged `gap`, drawn dotted.
 */
export function buildTrackFeatures(
	points: readonly ReplayViewPoint[],
	mode: ReplayColorMode,
): { type: 'FeatureCollection'; features: LineFeature[] } {
	const features: LineFeature[] = []
	let run: LineFeature | null = null
	for (let i = 1; i < points.length; i++) {
		const previous = points[i - 1] as ReplayViewPoint
		const point = points[i] as ReplayViewPoint
		const from: [number, number] = [previous.lon, previous.lat]
		const to: [number, number] = [point.lon, point.lat]
		if (point.capturedAt - previous.capturedAt > REPLAY_GAP_MS) {
			features.push(line(SENDING_COLORS.none, true, [from, to]))
			run = null
			continue
		}
		const color = pointColor(mode, point)
		if (run && run.properties.color === color) run.geometry.coordinates.push(to)
		else {
			run = line(color, false, [from, to])
			features.push(run)
		}
	}
	return { type: 'FeatureCollection', features }
}

function line(color: string, gap: boolean, coordinates: [number, number][]): LineFeature {
	return {
		type: 'Feature',
		properties: { color, gap },
		geometry: { type: 'LineString', coordinates },
	}
}
