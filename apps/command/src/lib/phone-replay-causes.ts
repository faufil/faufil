// (mockup 2601-rejeu-suivi/01) — the wording of « À regarder »: each episode of a
// replayed Suivi, with what the phone's measures say about it: why no point came, where the
// points kept without network went, and the network and power saver behind a slow sending.
import { type MeasureTracks, isStopped, mainNetwork } from './phone-replay-measures'
import { formatReplayDuration } from './phone-replay-view'
import type { RouterOutputs } from './trpc'

export type Episode = RouterOutputs['phoneReplay']['getReplay']['episodes'][number]
type Translate = (key: string, options?: Record<string, unknown>) => string
const key = 'instanceAdmin.replay'
/** A burst received this long after the network came back still ends that episode. */
const BURST_AFTER_NETWORK_MS = 5 * 60_000

const ms = (value: Date | string) => new Date(value).getTime()

/** Android's `ApplicationExitInfo` reasons, as « low_memory » or « REASON_LOW_MEMORY ». */
const EXIT_REASONS = [
	'low_memory',
	'user_requested',
	'user_stopped',
	'crash',
	'crash_native',
	'anr',
]
function exitReason(raw: string | null): string {
	const reason = raw?.toLowerCase().replace(/^reason_/, '') ?? ''
	return EXIT_REASONS.includes(reason) ? reason : 'other'
}

export const networkLabel = (t: Translate, network: string) => t(`${key}.network.${network}`)

/** The burst that sent the points kept during a stretch without network. */
function burstAfter(
	episode: Extract<Episode, { kind: 'noNetwork' }>,
	episodes: readonly Episode[],
) {
	const from = ms(episode.from)
	const to = ms(episode.to) + BURST_AFTER_NETWORK_MS
	return episodes.find(
		(other): other is Extract<Episode, { kind: 'burst' }> =>
			other.kind === 'burst' && ms(other.receivedAt) >= from && ms(other.receivedAt) <= to,
	)
}

/** Bursts a stretch without network already explains are not listed twice. */
export function listedEpisodes(episodes: readonly Episode[]): Episode[] {
	const explained = new Set(
		episodes.flatMap((episode) =>
			episode.kind === 'noNetwork' ? [burstAfter(episode, episodes)] : [],
		),
	)
	return episodes
		.filter((episode) => !explained.has(episode as Extract<Episode, { kind: 'burst' }>))
		.sort((a, b) => ms(a.from) - ms(b.from))
}

function gapDetail(
	t: Translate,
	episode: Extract<Episode, { kind: 'gap' }>,
	tracks: MeasureTracks,
) {
	if (episode.cause === 'unknown') return undefined
	if (episode.cause !== 'appStopped') return t(`${key}.causes.${episode.cause}`)
	const stop = tracks.app.find(
		(span) => isStopped(span.value) && span.to >= ms(episode.from) && span.from <= ms(episode.to),
	)
	const reason = stop && isStopped(stop.value) ? stop.value.stopped : null
	return t(`${key}.causes.exit.${exitReason(reason)}`)
}

/** « 4G présente, économiseur de batterie activé », or nothing the measures can say. */
function sendingContext(t: Translate, from: number, to: number, tracks: MeasureTracks) {
	const network = mainNetwork(tracks.network, from, to)
	const saver = tracks.app.some(
		(span) => span.value === 'powerSaver' && span.to > from && span.from < to,
	)
	const parts = [
		network && t(`${key}.causes.networkPresent`, { network: networkLabel(t, network) }),
		saver && t(`${key}.causes.powerSaver`),
	].filter(Boolean) as string[]
	const text = parts.join(', ')
	return text ? text.charAt(0).toUpperCase() + text.slice(1) : undefined
}

export function describeEpisode(
	t: Translate,
	time: Intl.DateTimeFormat,
	episode: Episode,
	context: { episodes: readonly Episode[]; tracks: MeasureTracks },
): { title: string; detail?: string } {
	const k = `${key}.episodes.${episode.kind}`
	const from = ms(episode.from)
	const to = ms(episode.to)
	switch (episode.kind) {
		case 'gap':
			return {
				title: t(`${k}.title`, { duration: formatReplayDuration(t, episode.seconds) }),
				detail: gapDetail(t, episode, context.tracks),
			}
		case 'noNetwork': {
			const burst = burstAfter(episode, context.episodes)
			return {
				title: t(`${k}.title`, { duration: formatReplayDuration(t, episode.seconds) }),
				detail: burst && t(`${k}.detail`, { time: time.format(new Date(burst.receivedAt)) }),
			}
		}
		case 'burst':
			return {
				title: t(`${k}.title`, { count: episode.pointCount }),
				detail: t(`${k}.detail`, {
					time: time.format(new Date(episode.receivedAt)),
					lag: formatReplayDuration(t, episode.maxLagSeconds),
				}),
			}
		case 'spacedSending':
			return {
				title: t(`${k}.title`, {
					interval: formatReplayDuration(t, episode.medianIntervalSeconds),
				}),
				detail:
					sendingContext(t, from, to, context.tracks) ??
					t(`${k}.detail`, { count: episode.burstCount }),
			}
		case 'slowSending': {
			const network = mainNetwork(context.tracks.network, from, to)
			return {
				title: network ? t(`${k}.titleOn`, { network: networkLabel(t, network) }) : t(`${k}.title`),
				detail: t(`${k}.detail`, {
					count: episode.pointCount,
					lag: formatReplayDuration(t, episode.maxLagSeconds),
				}),
			}
		}
	}
}

/** « 1 trou, app arrêtée » when every gap has the same known cause. */
export function gapsSummary(t: Translate, episodes: readonly Episode[]): string {
	const gaps = episodes.filter((episode) => episode.kind === 'gap')
	const causes = new Set(gaps.map((gap) => gap.cause))
	const [cause] = causes
	const count = t(`${key}.tiles.gaps`, { count: gaps.length })
	return causes.size === 1 && cause !== 'unknown'
		? t(`${key}.tiles.gapsCause`, { count, cause: t(`${key}.causes.short.${cause}`) })
		: count
}
