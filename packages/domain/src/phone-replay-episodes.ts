// « À regarder » : les épisodes d'un rejeu de Suivi. Fonctions pures, sur
// des points triés par heure de capture croissante.
//
// `positions.received_at` vient de `now()` : les points d'un même lot ont la même valeur.
// C'est ce qui permet de reconnaître un paquet.

import { type ReplayPause, type ReplayPoint, lagSeconds, uncoveredGapMs } from './phone-replay'
import { INSTANTANEOUS_FRAME_MAX_LAG_SECONDS } from './supervision-interval'

/** Un paquet : au moins 5 points reçus ensemble... */
export const BURST_MIN_POINTS = 5
/** ...dont un a plus d'une minute de retard. */
export const BURST_MIN_LAG_SECONDS = 60
/** Un envoi ralenti : au moins 5 points à la suite à plus de 10 s, hors paquet. */
export const SLOW_SENDING_MIN_POINTS = 5

export type ReplayEpisode =
	| { kind: 'gap'; from: Date; to: Date; seconds: number }
	| {
			kind: 'burst'
			receivedAt: Date
			from: Date
			to: Date
			pointCount: number
			maxLagSeconds: number
	  }
	| {
			kind: 'spacedSending'
			from: Date
			to: Date
			burstCount: number
			medianIntervalSeconds: number
	  }
	| { kind: 'slowSending'; from: Date; to: Date; pointCount: number; maxLagSeconds: number }

type Burst = Extract<ReplayEpisode, { kind: 'burst' }>

function findGaps(points: readonly ReplayPoint[], pauses: readonly ReplayPause[]): ReplayEpisode[] {
	const gaps: ReplayEpisode[] = []
	for (let i = 1; i < points.length; i++) {
		const from = (points[i - 1] as ReplayPoint).capturedAt
		const to = (points[i] as ReplayPoint).capturedAt
		const uncovered = uncoveredGapMs(from, to, pauses)
		if (uncovered > 0) gaps.push({ kind: 'gap', from, to, seconds: uncovered / 1000 })
	}
	return gaps
}

function groupByReceivedAt(points: readonly ReplayPoint[]): Map<number, ReplayPoint[]> {
	const groups = new Map<number, ReplayPoint[]>()
	for (const point of points) {
		const key = point.receivedAt.getTime()
		const group = groups.get(key)
		if (group) group.push(point)
		else groups.set(key, [point])
	}
	return groups
}

function toBurst(receivedAt: number, group: readonly ReplayPoint[]): Burst | null {
	if (group.length < BURST_MIN_POINTS) return null
	const maxLagSeconds = Math.max(...group.map(lagSeconds))
	if (maxLagSeconds <= BURST_MIN_LAG_SECONDS) return null
	return {
		kind: 'burst',
		receivedAt: new Date(receivedAt),
		from: (group[0] as ReplayPoint).capturedAt,
		to: (group[group.length - 1] as ReplayPoint).capturedAt,
		pointCount: group.length,
		maxLagSeconds,
	}
}

/** Les paquets, dans l'ordre de réception. */
export function findBursts(points: readonly ReplayPoint[]): Burst[] {
	const bursts: Burst[] = []
	for (const [receivedAt, group] of groupByReceivedAt(points)) {
		const burst = toBurst(receivedAt, group)
		if (burst) bursts.push(burst)
	}
	return bursts.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime())
}

function median(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b)
	const middle = Math.floor(sorted.length / 2)
	return sorted.length % 2 === 1
		? (sorted[middle] as number)
		: ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2
}

function spacedSending(run: readonly Burst[]): ReplayEpisode {
	const intervals = run
		.slice(1)
		.map((burst, i) => (burst.receivedAt.getTime() - (run[i] as Burst).receivedAt.getTime()) / 1000)
	return {
		kind: 'spacedSending',
		from: (run[0] as Burst).receivedAt,
		to: (run[run.length - 1] as Burst).receivedAt,
		burstCount: run.length,
		medianIntervalSeconds: median(intervals),
	}
}

/**
 * Les envois espacés : au moins deux paquets à la suite, sans point en direct reçu entre
 * eux, avec leur intervalle médian.
 */
export function findSpacedSending(
	points: readonly ReplayPoint[],
	bursts: readonly Burst[],
): ReplayEpisode[] {
	const liveReceipts = points
		.filter((point) => lagSeconds(point) <= INSTANTANEOUS_FRAME_MAX_LAG_SECONDS)
		.map((point) => point.receivedAt.getTime())
	const liveBetween = (a: Burst, b: Burst) =>
		liveReceipts.some((at) => at > a.receivedAt.getTime() && at < b.receivedAt.getTime())

	const episodes: ReplayEpisode[] = []
	let run: Burst[] = []
	for (const burst of bursts) {
		const previous = run[run.length - 1]
		if (previous && liveBetween(previous, burst)) {
			if (run.length >= 2) episodes.push(spacedSending(run))
			run = []
		}
		run.push(burst)
	}
	if (run.length >= 2) episodes.push(spacedSending(run))
	return episodes
}

/** Les envois ralentis : au moins 5 points à la suite à plus de 10 s, hors paquet. */
export function findSlowSending(
	points: readonly ReplayPoint[],
	bursts: readonly Burst[],
): ReplayEpisode[] {
	const burstReceipts = new Set(bursts.map((burst) => burst.receivedAt.getTime()))
	const episodes: ReplayEpisode[] = []
	let run: ReplayPoint[] = []
	const close = () => {
		if (run.length >= SLOW_SENDING_MIN_POINTS) {
			episodes.push({
				kind: 'slowSending',
				from: (run[0] as ReplayPoint).capturedAt,
				to: (run[run.length - 1] as ReplayPoint).capturedAt,
				pointCount: run.length,
				maxLagSeconds: Math.max(...run.map(lagSeconds)),
			})
		}
		run = []
	}
	for (const point of points) {
		const slow =
			lagSeconds(point) > INSTANTANEOUS_FRAME_MAX_LAG_SECONDS &&
			!burstReceipts.has(point.receivedAt.getTime())
		if (slow) run.push(point)
		else close()
	}
	close()
	return episodes
}

/** Tous les épisodes d'un rejeu, du plus ancien au plus récent. */
export function findReplayEpisodes(
	points: readonly ReplayPoint[],
	pauses: readonly ReplayPause[],
): ReplayEpisode[] {
	const bursts = findBursts(points)
	return [
		...findGaps(points, pauses),
		...bursts,
		...findSpacedSending(points, bursts),
		...findSlowSending(points, bursts),
	].sort((a, b) => episodeStart(a) - episodeStart(b))
}

function episodeStart(episode: ReplayEpisode): number {
	return episode.from.getTime()
}
