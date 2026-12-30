import type { ServerMetricsPeriod } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { currentLevel } from '@/lib/server-load-level'
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { MetricCurve } from './metric-curve'
import { ServerHealthBanner } from './server-health-line'
import { type ServerMetricsData, useCurveAxes } from './server-metrics-axes'
import { NavisBlock } from './server-metrics-navis'
import { CurveCard } from './server-metrics-shared'
import { ServerNowCards } from './server-now-cards'
import { CURVE_STROKE, useServerFormat } from './server-now-format'
import { PeriodPicker } from './server-period-picker'

// Polling follows the existing precedent: one new point per minute, so a 60 s refetch is all it takes.
const SERVER_METRICS_REFRESH_INTERVAL_MS = 60_000
const key = 'instanceAdmin.server'

// Santé: a sentence on the state of the server, « Maintenant » (the last 10 minutes, whatever
// the period), then « Évolution » with the period and the Machine and Faufil curves.
// Instance Managers only (the layout's guard, and `requireInstanceManager` on the procedure).
export function ServerMetricsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [period, setPeriod] = useState<ServerMetricsPeriod>('24h')
	const { data, isLoading } = useQuery(
		trpc.instanceAdmin.serverMetrics.queryOptions(
			{ period },
			{ refetchInterval: SERVER_METRICS_REFRESH_INTERVAL_MS },
		),
	)
	const fmt = useServerFormat(period)

	return (
		<section className="flex flex-col gap-6" data-testid="server-metrics">
			<AdminPageHeader title={t('instanceAdmin.nav.health')} />
			{data && <ServerHealthBanner data={data} />}
			{data?.current && (
				<section className="flex flex-col gap-3">
					<h2 className="flex items-baseline gap-2 text-lg font-semibold">
						{t(`${key}.now.title`)}
						<span className="text-sm font-normal text-muted-foreground">
							{t(`${key}.now.measuredAt`, { time: fmt.clock(data.current.at) })}
						</span>
					</h2>
					<ServerNowCards data={data} period={period} />
				</section>
			)}
			<section className="flex flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-lg font-semibold">{t(`${key}.evolution`)}</h2>
					<PeriodPicker period={period} onPeriod={setPeriod} />
				</div>
				{isLoading || !data ? (
					<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
				) : (
					<>
						<section className="flex flex-col gap-3">
							<h3 className="font-semibold">{t(`${key}.machine`)}</h3>
							<MachineCurves data={data} period={period} />
						</section>
						<NavisBlock data={data} />
					</>
				)}
			</section>
		</section>
	)
}

function MachineCurves({ data, period }: { data: ServerMetricsData; period: ServerMetricsPeriod }) {
	const { t } = useTranslation()
	const axesFor = useCurveAxes(data)
	const fmt = useServerFormat(period)
	const last = data.points[data.points.length - 1]

	if (!data.configured) {
		return (
			<p className="text-sm text-muted-foreground" data-testid="server-metrics-not-configured">
				{t(`${key}.notConfigured`)}
			</p>
		)
	}
	if (!last) return <p className="text-sm text-muted-foreground">{t(`${key}.noData`)}</p>

	const now = data.current
	const gb = (v: number) => t(`${key}.axis.gb`, { value: fmt.gb(v) })
	const mbps = (v: number) => t(`${key}.axis.mbps`, { value: fmt.mbps(v) })
	const cores = (v: number) => t(`${key}.now.coresValue`, { count: v, value: fmt.cores(v) })
	const peakOf = (peak: { value: number } | null | undefined, show: (v: number) => string) =>
		peak ? t(`${key}.curvePeak`, { value: show(peak.value) }) : ''
	const mounts = Object.keys(last.disks)
	const curves = [
		{
			id: 'cpu',
			title: t(`${key}.cpu.title`),
			points: data.points.map((p) => p.cpuCoresUsed),
			max: last.cpuCores,
			show: cores,
			peak: peakOf(data.peaks.cpu, cores),
			level: currentLevel('cpu', now?.cpu?.percent),
		},
		{
			id: 'memory',
			title: t(`${key}.memory.title`),
			points: data.points.map((p) => p.memUsedBytes),
			max: last.memTotalBytes,
			show: gb,
			peak: peakOf(data.peaks.memory, gb),
			level: currentLevel('memory', now?.memory?.percent),
		},
		...mounts.map((mount) => ({
			id: mounts.length === 1 ? 'disk' : `disk-${mount}`,
			title: mounts.length === 1 ? t(`${key}.disk.title`) : `${t(`${key}.disk.title`)} ${mount}`,
			points: data.points.map((p) => p.disks[mount]?.usedBytes ?? null),
			max: last.disks[mount]?.totalBytes ?? null,
			show: gb,
			peak: peakOf(data.peaks.disks[mount], gb),
			level: currentLevel('disk', now?.disks[mount]?.percent),
		})),
		{
			id: 'network',
			title: t(`${key}.network.title`),
			points: data.points.map((p) =>
				p.netRxBytesPerSec === null && p.netTxBytesPerSec === null
					? null
					: Math.max(p.netRxBytesPerSec ?? 0, p.netTxBytesPerSec ?? 0),
			),
			max: null,
			show: mbps,
			peak: peakOf(data.peaks.network, mbps),
			level: currentLevel('network', now?.network?.percent),
		},
	]

	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-3">
			{curves.map((curve) => (
				<CurveCard
					key={curve.id}
					testId={`server-metrics-curve-${curve.id}`}
					title={curve.title}
					value={curve.peak}
				>
					<MetricCurve
						label={curve.title}
						points={curve.points}
						max={curve.max ?? undefined}
						axes={axesFor(curve.points, curve.max, curve.show)}
						strokeClassName={CURVE_STROKE[curve.level]}
					/>
				</CurveCard>
			))}
		</div>
	)
}
