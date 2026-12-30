// (mockup 2601-rejeu-suivi/01) — the summary of a replayed Suivi: the tiles at
// the top, and the battery lost per hour on each network at the bottom.
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { type Episode, gapsSummary, networkLabel } from '@/lib/phone-replay-causes'
import type { NetworkDrain } from '@/lib/phone-replay-measures'
import {
	type ReplayViewPoint,
	formatReplayDuration,
	medianLagSeconds,
} from '@/lib/phone-replay-view'
import type { RouterOutputs } from '@/lib/trpc'

type Replay = RouterOutputs['phoneReplay']['getReplay']
const key = 'instanceAdmin.replay'

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
	return (
		<div className="flex flex-col gap-0.5 rounded-xl border bg-card px-4 py-3">
			<span className="text-sm text-muted-foreground">{label}</span>
			<span className="text-2xl font-semibold tabular-nums">{value}</span>
			{detail && <span className="text-xs text-muted-foreground">{detail}</span>}
		</div>
	)
}

function batteryEnds(points: readonly ReplayViewPoint[]) {
	const levels = points.flatMap((point) =>
		point.batteryLevel === null ? [] : [point.batteryLevel],
	)
	return levels.length === 0 ? null : { start: levels[0], end: levels[levels.length - 1] }
}

// Memoised: the cursor re-renders the page on every frame of the playback.
export const SummaryTiles = memo(function SummaryTiles({
	summary,
	episodes,
	points,
	hasNetwork,
}: {
	summary: NonNullable<Replay['summary']>
	episodes: readonly Episode[]
	points: readonly ReplayViewPoint[]
	/** Measured: the « Sans réseau » tile is shown. */
	hasNetwork: boolean
}) {
	const { t, i18n } = useTranslation()
	const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' })
	const decimal = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 })
	const median = medianLagSeconds(points)
	const battery = batteryEnds(points)
	const noNetwork = episodes.filter((episode) => episode.kind === 'noNetwork')
	const noNetworkSeconds = noNetwork.reduce((total, episode) => total + episode.seconds, 0)
	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
			<Tile
				label={t(`${key}.tiles.live`)}
				value={percent.format(summary.liveShare)}
				detail={t(`${key}.tiles.liveDetail`, {
					count: Math.round(summary.liveShare * summary.pointCount),
					total: summary.pointCount,
				})}
			/>
			<Tile
				label={t(`${key}.tiles.longestLag`)}
				value={formatReplayDuration(t, summary.longestLagSeconds)}
				detail={
					median === null
						? undefined
						: t(`${key}.tiles.medianLag`, { lag: formatReplayDuration(t, median) })
				}
			/>
			<Tile
				label={t(`${key}.tiles.silent`)}
				value={t(`${key}.sessions.minutes`, { count: Math.round(summary.silentSeconds / 60) })}
				detail={gapsSummary(t, episodes)}
			/>
			{hasNetwork && (
				<Tile
					label={t(`${key}.tiles.noNetwork`)}
					value={t(`${key}.sessions.minutes`, { count: Math.round(noNetworkSeconds / 60) })}
					detail={t(`${key}.tiles.passages`, { count: noNetwork.length })}
				/>
			)}
			<Tile
				label={t(`${key}.tiles.battery`)}
				value={
					summary.batteryLossPerHour === null
						? t(`${key}.unknown`)
						: t(`${key}.tiles.batteryPerHour`, {
								value: decimal.format(summary.batteryLossPerHour),
							})
				}
				detail={battery ? t(`${key}.tiles.batteryEnds`, battery) : undefined}
			/>
		</div>
	)
})

/** No bar under 10 min of measures, nor under 2 points lost on an iPhone. */
export function BatteryByNetwork({ drains }: { drains: readonly NetworkDrain[] }) {
	const { t, i18n } = useTranslation()
	if (drains.length === 0) return null
	const decimal = new Intl.NumberFormat(i18n.language, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	})
	const top = Math.max(...drains.map((drain) => drain.perHour ?? 0), 1)
	return (
		<section className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3.5">
			<h2 className="text-lg font-semibold">{t(`${key}.drain.title`)}</h2>
			<ul className="grid grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] gap-x-10 gap-y-2.5">
				{drains.map((drain) => (
					<li
						key={drain.network}
						className="grid grid-cols-[9.5rem_minmax(0,1fr)_4rem] items-center gap-3"
					>
						<span>
							{networkLabel(t, drain.network)}{' '}
							<span className="text-sm text-muted-foreground">
								{formatReplayDuration(t, drain.seconds)}
							</span>
						</span>
						<span className="h-3.5">
							{drain.perHour !== null && (
								<span
									className="block h-full rounded-r bg-[#2f7d6b] dark:bg-[#4fb89a]"
									style={{ width: `${(drain.perHour / top) * 100}%` }}
								/>
							)}
						</span>
						<span
							className="text-right font-semibold tabular-nums"
							title={drain.perHour === null ? t(`${key}.drain.tooShort`) : undefined}
						>
							{drain.perHour === null
								? '–'
								: t(`${key}.timeline.percent`, { value: decimal.format(drain.perHour) })}
						</span>
					</li>
				))}
			</ul>
		</section>
	)
}
