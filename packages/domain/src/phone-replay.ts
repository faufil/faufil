// Le Suivi : les positions d'une personne dans une Opération, d'un seul
// tenant. Calculé à la lecture, jamais enregistré : les deux durées ci-dessous peuvent
// changer sans migration.

import { INSTANTANEOUS_FRAME_MAX_LAG_SECONDS } from './supervision-interval'

/** Un Suivi se coupe quand deux positions sont séparées de plus de 2 heures. */
export const TRACKING_SESSION_SILENCE_SPLIT_MS = 2 * 3_600_000
/** Un Suivi ne dure jamais plus de 24 heures : la position suivante en ouvre un autre. */
export const TRACKING_SESSION_MAX_DURATION_MS = 24 * 3_600_000
/** Plus de 3 minutes entre deux positions, hors Pause : un trou. */
export const REPLAY_GAP_MS = 3 * 60_000

export interface ReplayPoint {
	capturedAt: Date
	receivedAt: Date
	batteryLevel: number | null
}

export interface ReplayPause {
	start: Date
	end: Date | null
}

export type ReplayBandKind = 'live' | 'late' | 'none' | 'paused'

export interface ReplayBand {
	kind: ReplayBandKind
	from: Date
	to: Date
}

export interface TrackingSessionSummary {
	startedAt: Date
	endedAt: Date
	pointCount: number
	/** Part des points arrivés en 10 s au plus, de 0 à 1. */
	liveShare: number
	longestLagSeconds: number
	/** Somme des trous (plus de 3 minutes sans point), Pauses retirées. */
	silentSeconds: number
	/** Points de batterie perdus par heure. Null sans deux relevés, ou sans durée. */
	batteryLossPerHour: number | null
	bands: ReplayBand[]
}

/** Délai d'arrivée d'un point, jamais négatif (horloge du téléphone en avance). */
export function lagSeconds(point: Pick<ReplayPoint, 'capturedAt' | 'receivedAt'>): number {
	return Math.max(0, (point.receivedAt.getTime() - point.capturedAt.getTime()) / 1000)
}

export function isLivePoint(point: Pick<ReplayPoint, 'capturedAt' | 'receivedAt'>): boolean {
	return lagSeconds(point) <= INSTANTANEOUS_FRAME_MAX_LAG_SECONDS
}

/**
 * Découpe des positions triées par heure de capture croissante en Suivis. Un passage de
 * minuit ne coupe rien.
 */
export function splitIntoTrackingSessions<T extends { capturedAt: Date }>(
	points: readonly T[],
): T[][] {
	const sessions: T[][] = []
	let current: T[] = []
	for (const point of points) {
		const first = current[0]
		const last = current[current.length - 1]
		const startsNew =
			first === undefined ||
			last === undefined ||
			point.capturedAt.getTime() - last.capturedAt.getTime() > TRACKING_SESSION_SILENCE_SPLIT_MS ||
			point.capturedAt.getTime() - first.capturedAt.getTime() >= TRACKING_SESSION_MAX_DURATION_MS
		if (startsNew && current.length > 0) {
			sessions.push(current)
			current = []
		}
		current.push(point)
	}
	if (current.length > 0) sessions.push(current)
	return sessions
}

/** Durée, en millisecondes, de `[from, to]` couverte par une Pause. */
export function pausedMsWithin(from: Date, to: Date, pauses: readonly ReplayPause[]): number {
	let covered = 0
	for (const pause of pauses) {
		const start = Math.max(from.getTime(), pause.start.getTime())
		const end = Math.min(to.getTime(), pause.end?.getTime() ?? Number.POSITIVE_INFINITY)
		if (end > start) covered += end - start
	}
	return Math.min(covered, to.getTime() - from.getTime())
}

/** Durée sans point entre deux positions, Pauses retirées ; 0 si ce n'est pas un trou. */
export function uncoveredGapMs(from: Date, to: Date, pauses: readonly ReplayPause[]): number {
	const span = to.getTime() - from.getTime()
	if (span <= REPLAY_GAP_MS) return 0
	const uncovered = span - pausedMsWithin(from, to, pauses)
	return uncovered > REPLAY_GAP_MS ? uncovered : 0
}

function segmentKind(
	previous: ReplayPoint,
	point: ReplayPoint,
	pauses: readonly ReplayPause[],
): ReplayBandKind {
	const span = point.capturedAt.getTime() - previous.capturedAt.getTime()
	if (span > REPLAY_GAP_MS) {
		return uncoveredGapMs(previous.capturedAt, point.capturedAt, pauses) > 0 ? 'none' : 'paused'
	}
	return isLivePoint(point) ? 'live' : 'late'
}

/**
 * Les périodes en direct, en retard, sans point et en Pause, à la suite, pour dessiner la
 * bande d'un Suivi. Chaque intervalle entre deux points prend l'état du second ; un trou
 * couvert par une Pause est `paused`.
 */
export function buildReplayBands(
	points: readonly ReplayPoint[],
	pauses: readonly ReplayPause[],
): ReplayBand[] {
	const bands: ReplayBand[] = []
	for (let i = 1; i < points.length; i++) {
		const previous = points[i - 1] as ReplayPoint
		const point = points[i] as ReplayPoint
		const kind = segmentKind(previous, point, pauses)
		const last = bands[bands.length - 1]
		if (last && last.kind === kind) last.to = point.capturedAt
		else bands.push({ kind, from: previous.capturedAt, to: point.capturedAt })
	}
	return bands
}

/**
 * Points de batterie perdus par heure. Seules les baisses comptent : un téléphone remis en
 * charge ne rend pas la batterie perdue avant.
 */
export function batteryLossPerHour(points: readonly ReplayPoint[]): number | null {
	let lost = 0
	let previous: { level: number; at: number } | null = null
	let first: number | null = null
	for (const point of points) {
		if (point.batteryLevel === null) continue
		const at = point.capturedAt.getTime()
		first ??= at
		if (previous && point.batteryLevel < previous.level) lost += previous.level - point.batteryLevel
		previous = { level: point.batteryLevel, at }
	}
	if (first === null || previous === null || previous.at === first) return null
	return lost / ((previous.at - first) / 3_600_000)
}

/** Les chiffres d'un Suivi. `points` est non vide et trié par heure de capture. */
export function summarizeTrackingSession(
	points: readonly ReplayPoint[],
	pauses: readonly ReplayPause[],
): TrackingSessionSummary {
	const first = points[0]
	const last = points[points.length - 1]
	if (!first || !last) throw new Error('summarizeTrackingSession needs at least one point')
	let live = 0
	let longestLagSeconds = 0
	let silentMs = 0
	for (let i = 0; i < points.length; i++) {
		const point = points[i] as ReplayPoint
		if (isLivePoint(point)) live++
		longestLagSeconds = Math.max(longestLagSeconds, lagSeconds(point))
		const previous = points[i - 1]
		if (previous) silentMs += uncoveredGapMs(previous.capturedAt, point.capturedAt, pauses)
	}
	return {
		startedAt: first.capturedAt,
		endedAt: last.capturedAt,
		pointCount: points.length,
		liveShare: live / points.length,
		longestLagSeconds,
		silentSeconds: silentMs / 1000,
		batteryLossPerHour: batteryLossPerHour(points),
		bands: buildReplayBands(points, pauses),
	}
}

/** Au-delà de ce nombre de points, le rejeu en garde un sur N. */
export const REPLAY_MAX_POINTS = 20_000

/** Garde un point sur N (le premier, puis tous les N), N choisi pour tenir sous la limite. */
export function samplePoints<T>(
	points: readonly T[],
	max = REPLAY_MAX_POINTS,
): { points: T[]; every: number } {
	const every = Math.max(1, Math.ceil(points.length / max))
	if (every === 1) return { points: [...points], every }
	return { points: points.filter((_, index) => index % every === 0), every }
}
