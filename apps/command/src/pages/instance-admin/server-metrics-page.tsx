import {
	CAPACITY_THRESHOLDS,
	CPU_THRESHOLDS,
	DISK_THRESHOLDS,
	type ServerMetricsPeriod,
	type UsageThresholds,
	classifyUsagePercent,
} from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { MetricCurve } from './metric-curve'
import { ServerHealthLine } from './server-health-line'
import { type ServerMetricsData, useCurveAxes } from './server-metrics-axes'
import { NavisBlock } from './server-metrics-navis'
import { CurveCard, MB, gb, percent } from './server-metrics-shared'

// Polling follows the existing precedent: one new point per minute, so a 60 s refetch is all it takes.
const SERVER_METRICS_REFRESH_INTERVAL_MS = 60_000
const key = 'instanceAdmin.server'

// Laid out as in mockup admin-11 — Serveur, Santé: a sentence on the state
// of the server, the period, then « Machine » (node-exporter) and « Faufil » in curve cards.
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

	return (
		<section className="flex flex-col gap-5" data-testid="server-metrics">
			<ServerHealthLine data={data} period={period} onPeriod={setPeriod} />
			{isLoading || !data ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<>
					<section className="flex flex-col gap-3">
						<h2 className="text-lg font-semibold">{t(`${key}.machine`)}</h2>
						<MachineCards data={data} />
					</section>
					<NavisBlock data={data} />
				</>
			)}
		</section>
	)
}

// Amber over the warning threshold, red over the alert one (server-load.ts).
function strokeFor(part: number | null, whole: number | null, thresholds: UsageThresholds) {
	if (part === null || !whole) return undefined
	const level = classifyUsagePercent((part / whole) * 100, thresholds)
	return level === 'alert' ? 'stroke-destructive' : level === 'warn' ? 'stroke-warning' : undefined
}

function MachineCards({ data }: { data: ServerMetricsData }) {
	const { t, i18n } = useTranslation()
	const axesFor = useCurveAxes(data)
	const last = data.points[data.points.length - 1]

	if (!data.configured) {
		return (
			<p className="text-sm text-muted-foreground" data-testid="server-metrics-not-configured">
				{t(`${key}.notConfigured`)}
			</p>
		)
	}
	if (!last) return <p className="text-sm text-muted-foreground">{t(`${key}.noData`)}</p>

	const fmtGb = (bytes: number) => t(`${key}.axis.gb`, { value: gb(bytes, i18n.language) })
	const fmtMbps = (bytes: number) => t(`${key}.axis.mbps`, { value: rate(bytes, i18n.language) })
	const fmtCores = (cores: number) =>
		cores.toLocaleString(i18n.language, { maximumFractionDigits: 1 })
	const capacity = data.networkCapacityMbps === null ? null : (data.networkCapacityMbps * MB) / 8
	const memPoints = data.points.map((p) => p.memUsedBytes)
	const cpuPoints = data.points.map((p) => p.cpuCoresUsed)
	const netPoints = data.points.map((p) =>
		p.netRxBytesPerSec === null && p.netTxBytesPerSec === null
			? null
			: (p.netRxBytesPerSec ?? 0) + (p.netTxBytesPerSec ?? 0),
	)
	const mounts = Object.keys(last.disks)

	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-3">
			<CurveCard
				testId="server-metrics-cpu"
				title={t(`${key}.cpu.title`)}
				value={t(`${key}.cpu.cores`, {
					count: last.cpuCoresUsed ?? 0,
					used: last.cpuCoresUsed === null ? '–' : fmtCores(last.cpuCoresUsed),
					total: last.cpuCores ?? '–',
				})}
			>
				<MetricCurve
					label={t(`${key}.cpu.title`)}
					points={cpuPoints}
					max={last.cpuCores ?? undefined}
					axes={axesFor(cpuPoints, last.cpuCores, fmtCores)}
					strokeClassName={strokeFor(last.cpuCoresUsed, last.cpuCores, CPU_THRESHOLDS)}
				/>
			</CurveCard>

			<CurveCard
				testId="server-metrics-memory"
				title={t(`${key}.memory.title`)}
				value={t(`${key}.usedOfTotal`, {
					used: gb(last.memUsedBytes, i18n.language),
					total: gb(last.memTotalBytes, i18n.language),
				})}
			>
				<MetricCurve
					label={t(`${key}.memory.title`)}
					points={memPoints}
					max={last.memTotalBytes ?? undefined}
					axes={axesFor(memPoints, last.memTotalBytes, fmtGb)}
					strokeClassName={strokeFor(last.memUsedBytes, last.memTotalBytes, CAPACITY_THRESHOLDS)}
				/>
			</CurveCard>

			{mounts.length === 0 && (
				<CurveCard testId="server-metrics-disk" title={t(`${key}.disk.title`)} value="–">
					<p className="text-sm text-muted-foreground">{t(`${key}.disk.none`)}</p>
				</CurveCard>
			)}
			{mounts.map((mount) => {
				const usage = last.disks[mount]
				const diskPoints = data.points.map((p) => p.disks[mount]?.usedBytes ?? null)
				return (
					<CurveCard
						key={mount}
						testId={mounts.length === 1 ? 'server-metrics-disk' : `server-metrics-disk-${mount}`}
						title={
							mounts.length === 1 ? t(`${key}.disk.title`) : `${t(`${key}.disk.title`)} ${mount}`
						}
						value={t(`${key}.usedOfTotal`, {
							used: gb(usage?.usedBytes ?? null, i18n.language),
							total: gb(usage?.totalBytes ?? null, i18n.language),
						})}
					>
						<MetricCurve
							label={`${t(`${key}.disk.title`)} ${mount}`}
							points={diskPoints}
							max={usage?.totalBytes}
							axes={axesFor(diskPoints, usage?.totalBytes, fmtGb)}
							strokeClassName={strokeFor(
								usage?.usedBytes ?? null,
								usage?.totalBytes ?? null,
								DISK_THRESHOLDS,
							)}
						/>
					</CurveCard>
				)
			})}

			<CurveCard
				testId="server-metrics-network"
				title={t(`${key}.network.title`)}
				value={t(`${key}.network.rates`, {
					up: rate(last.netTxBytesPerSec, i18n.language),
					down: rate(last.netRxBytesPerSec, i18n.language),
				})}
			>
				<MetricCurve
					label={t(`${key}.network.title`)}
					points={netPoints}
					axes={axesFor(netPoints, null, fmtMbps)}
				/>
				<p className="text-xs text-muted-foreground" data-testid="server-metrics-network-capacity">
					{capacity === null
						? t(`${key}.network.capacityUndeclared`)
						: t(`${key}.network.capacityShare`, {
								up: percent(last.netTxBytesPerSec, capacity),
								down: percent(last.netRxBytesPerSec, capacity),
							})}
				</p>
			</CurveCard>
		</div>
	)
}

function rate(bytesPerSec: number | null, locale: string): string {
	return bytesPerSec === null
		? '–'
		: (bytesPerSec / MB).toLocaleString(locale, { maximumFractionDigits: 1 })
}
