// Ce que les Mesures du téléphone ajoutent au rejeu d'un Suivi : l'écart
// d'horloge du téléphone, les périodes sans réseau, et la cause probable d'un trou.
// Fonctions pures, sur des mesures triées par heure de capture croissante.

import type { ReplayEpisode } from './phone-replay-episodes'

/** Sans réseau pendant 2 minutes et plus : un épisode. */
export const NO_NETWORK_EPISODE_MS = 2 * 60_000
/** Le téléphone a dormi quand l'écart entre ses deux temps depuis le démarrage grandit d'une minute. */
export const PHONE_ASLEEP_MIN_MS = 60_000

export interface ReplayMeasure {
	source: 'position' | 'phone'
	capturedAt: Date
	network: string | null
	isMoving: boolean | null
	launchId: string | null
	uptimeMs: number | null
	awakeUptimeMs: number | null
	clockOffsetMs: number | null
}

export interface LaunchClockOffset {
	launchId: string
	/** Première mesure de ce lancement. */
	from: Date
	offsetMs: number
}

export type GapCause = 'appStopped' | 'phoneAsleep' | 'noNetwork' | 'stationary' | 'unknown'

export type ExplainedReplayEpisode =
	| Exclude<ReplayEpisode, { kind: 'gap' }>
	| (Extract<ReplayEpisode, { kind: 'gap' }> & { cause: GapCause })
	| { kind: 'noNetwork'; from: Date; to: Date; seconds: number }

/**
 * L'écart d'horloge de chaque lancement de l'app : le plus petit mesuré, le moins faussé
 * par le temps de trajet sur le réseau.
 */
export function launchClockOffsets(measures: readonly ReplayMeasure[]): LaunchClockOffset[] {
	const byLaunch = new Map<string, LaunchClockOffset>()
	for (const measure of measures) {
		if (measure.source !== 'phone' || !measure.launchId || measure.clockOffsetMs === null) continue
		const known = byLaunch.get(measure.launchId)
		if (!known) {
			byLaunch.set(measure.launchId, {
				launchId: measure.launchId,
				from: measure.capturedAt,
				offsetMs: measure.clockOffsetMs,
			})
			continue
		}
		known.offsetMs = Math.min(known.offsetMs, measure.clockOffsetMs)
		if (measure.capturedAt < known.from) known.from = measure.capturedAt
	}
	return [...byLaunch.values()].sort((a, b) => a.from.getTime() - b.from.getTime())
}

/** L'écart qui vaut à cet instant : celui du dernier lancement commencé, sinon du premier, sinon 0. */
export function clockOffsetAt(offsets: readonly LaunchClockOffset[], at: Date): number {
	let current = offsets[0]
	for (const offset of offsets) {
		if (offset.from <= at) current = offset
		else break
	}
	return current?.offsetMs ?? 0
}

/**
 * Le point ramené à l'horloge du serveur pour le calcul du délai : `receivedAt` moins
 * l'écart. Le délai devient `receivedAt - (capturedAt + écart)`.
 */
export function withClockOffset<T extends { capturedAt: Date; receivedAt: Date }>(
	point: T,
	offsets: readonly LaunchClockOffset[],
): T {
	const offsetMs = clockOffsetAt(offsets, point.capturedAt)
	if (offsetMs === 0) return point
	return { ...point, receivedAt: new Date(point.receivedAt.getTime() - offsetMs) }
}

const phoneOnly = (measures: readonly ReplayMeasure[]) =>
	measures.filter((measure) => measure.source === 'phone')

/** Les périodes sans réseau de 2 minutes et plus, d'après les mesures `phone`. */
export function findNoNetworkEpisodes(
	measures: readonly ReplayMeasure[],
): ExplainedReplayEpisode[] {
	const episodes: ExplainedReplayEpisode[] = []
	let start: Date | null = null
	let lastNone: Date | null = null
	const close = (to: Date | null) => {
		const end = to ?? lastNone
		if (start && end && end.getTime() - start.getTime() >= NO_NETWORK_EPISODE_MS) {
			episodes.push({
				kind: 'noNetwork',
				from: start,
				to: end,
				seconds: (end.getTime() - start.getTime()) / 1000,
			})
		}
		start = null
		lastNone = null
	}
	for (const measure of phoneOnly(measures)) {
		if (measure.network === null) continue
		if (measure.network === 'none') {
			start ??= measure.capturedAt
			lastNone = measure.capturedAt
		} else if (start) close(measure.capturedAt)
	}
	close(null)
	return episodes
}

/** Les mesures `phone` qui encadrent un trou : la dernière avant, celles du trou, la première après. */
function measuresAround(phone: readonly ReplayMeasure[], from: Date, to: Date) {
	let first = 0
	let last = phone.length - 1
	phone.forEach((measure, i) => {
		if (measure.capturedAt <= from) first = i
	})
	for (let i = phone.length - 1; i >= 0; i--) {
		if ((phone[i] as ReplayMeasure).capturedAt >= to) last = i
	}
	return phone.slice(first, last + 1)
}

function sleptBetween(a: ReplayMeasure, b: ReplayMeasure): boolean {
	if (a.launchId !== b.launchId) return false
	if (a.uptimeMs === null || a.awakeUptimeMs === null) return false
	if (b.uptimeMs === null || b.awakeUptimeMs === null) return false
	const slept = b.uptimeMs - b.awakeUptimeMs - (a.uptimeMs - a.awakeUptimeMs)
	return slept >= PHONE_ASLEEP_MIN_MS
}

/**
 * La cause d'un trou, quand les mesures la donnent : l'app arrêtée (le lancement change),
 * le téléphone endormi, sans réseau, immobile, sinon « cause inconnue ».
 */
export function gapCause(measures: readonly ReplayMeasure[], from: Date, to: Date): GapCause {
	const around = measuresAround(phoneOnly(measures), from, to)
	const launches = new Set(around.map((measure) => measure.launchId).filter(Boolean))
	if (launches.size > 1) return 'appStopped'
	if (around.some((measure, i) => i > 0 && sleptBetween(around[i - 1] as ReplayMeasure, measure)))
		return 'phoneAsleep'
	if (around.some((measure) => measure.network === 'none')) return 'noNetwork'
	const lastBefore = measures.filter((measure) => measure.capturedAt <= from).at(-1)
	if (lastBefore?.isMoving === false) return 'stationary'
	return 'unknown'
}

/** Les épisodes d'un rejeu avec la cause de chaque trou et les périodes sans réseau. */
export function explainReplayEpisodes(
	episodes: readonly ReplayEpisode[],
	measures: readonly ReplayMeasure[],
): ExplainedReplayEpisode[] {
	const explained: ExplainedReplayEpisode[] = episodes.map((episode) =>
		episode.kind === 'gap'
			? { ...episode, cause: gapCause(measures, episode.from, episode.to) }
			: episode,
	)
	return [...explained, ...findNoNetworkEpisodes(measures)].sort(
		(a, b) => a.from.getTime() - b.from.getTime(),
	)
}
