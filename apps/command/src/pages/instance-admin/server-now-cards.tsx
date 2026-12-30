import type { LoadLevel, ServerLoadResource, ServerMetricsPeriod } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { currentLevel } from '@/lib/server-load-level'
import { cn } from '@/lib/utils'

import type { ServerMetricsData } from './server-metrics-axes'
import { MB } from './server-metrics-shared'
import { BAR_FILL, type ServerFormat, useServerFormat } from './server-now-format'

const key = 'instanceAdmin.server'
type Peak = { value: number; at: string } | null

interface NowFigure {
	testId: string
	title: string
	value: string
	unit: string
	percent: number | null
	resource: ServerLoadResource
	peak: string | null
	note?: string
}

type Now = NonNullable<ServerMetricsData['current']>

// The texts of each figure, built once from the formatter and the period.
function useFigureText(period: ServerMetricsPeriod) {
	const { t } = useTranslation()
	const fmt = useServerFormat(period)
	return {
		t,
		fmt,
		peak: (peak: Peak | undefined, show: (v: number) => string) =>
			peak
				? t(`${key}.now.peak`, {
						period: t(`${key}.periods.${period}`),
						value: show(peak.value),
						time: fmt.peakTime(peak.at),
					})
				: null,
		cores: (v: number) => t(`${key}.now.coresValue`, { count: v, value: fmt.cores(v) }),
		gb: (v: number) => t(`${key}.axis.gb`, { value: fmt.gb(v) }),
		mbps: (v: number) => t(`${key}.axis.mbps`, { value: fmt.mbps(v) }),
	}
}
type FigureText = ReturnType<typeof useFigureText>

function gaugeFigures(now: Now, peaks: ServerMetricsData['peaks'], x: FigureText): NowFigure[] {
	const { t, fmt } = x
	const mounts = Object.keys(now.disks)
	const disks = mounts.flatMap((mount) => {
		const disk = now.disks[mount]
		if (!disk) return []
		const one = mounts.length === 1
		return [
			{
				testId: one ? 'server-metrics-disk' : `server-metrics-disk-${mount}`,
				title: one ? t(`${key}.disk.title`) : `${t(`${key}.disk.title`)} ${mount}`,
				value: x.gb(disk.usedBytes),
				unit: t(`${key}.now.of`, { total: fmt.gb(disk.totalBytes) }),
				percent: disk.percent,
				resource: 'disk' as const,
				peak: x.peak(peaks.disks[mount], x.gb),
			},
		]
	})
	if (!now.memory) return disks
	const memory: NowFigure = {
		testId: 'server-metrics-memory',
		title: t(`${key}.memory.title`),
		value: x.gb(now.memory.usedBytes),
		unit: t(`${key}.now.of`, { total: fmt.gb(now.memory.totalBytes) }),
		percent: now.memory.percent,
		resource: 'memory',
		peak: x.peak(peaks.memory, x.gb),
	}
	return [memory, ...disks]
}

function cpuFigure(now: Now, peaks: ServerMetricsData['peaks'], x: FigureText): NowFigure[] {
	if (!now.cpu) return []
	const { coresUsed, cores, percent } = now.cpu
	return [
		{
			testId: 'server-metrics-cpu',
			title: x.t(`${key}.cpu.title`),
			value: x.fmt.cores(coresUsed),
			unit: x.t(`${key}.now.coresOf`, { count: coresUsed, total: cores }),
			percent,
			resource: 'cpu',
			peak: x.peak(peaks.cpu, x.cores),
		},
	]
}

// Without a declared line, the throughput alone: no percentage, no bar.
function networkFigure(data: ServerMetricsData, now: Now, x: FigureText): NowFigure[] {
	if (!now.network) return []
	const capacity = data.networkCapacityMbps === null ? null : (data.networkCapacityMbps * MB) / 8
	return [
		{
			testId: 'server-metrics-network',
			title: x.t(`${key}.network.title`),
			value: x.mbps(now.network.busiestBytesPerSec),
			unit: capacity === null ? '' : x.t(`${key}.now.of`, { total: x.fmt.mbps(capacity) }),
			percent: now.network.percent,
			resource: 'network',
			peak: x.peak(data.peaks.network, x.mbps),
			note: capacity === null ? x.t(`${key}.network.capacityUndeclared`) : undefined,
		},
	]
}

// « Maintenant »: one card per resource, read from `current` whatever the period. The
// percentage, the value over its total, a bar coloured by the current level, and the peak of
// the period chosen below.
export function ServerNowCards({
	data,
	period,
}: { data: ServerMetricsData; period: ServerMetricsPeriod }) {
	const text = useFigureText(period)
	const now = data.current
	if (!now) return null
	const figures = [
		...cpuFigure(now, data.peaks, text),
		...gaugeFigures(now, data.peaks, text),
		...networkFigure(data, now, text),
	]
	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
			{figures.map((figure) => (
				<NowCard key={figure.testId} figure={figure} fmt={text.fmt} />
			))}
		</div>
	)
}

function NowCard({ figure, fmt }: { figure: NowFigure; fmt: ServerFormat }) {
	const level: LoadLevel = currentLevel(figure.resource, figure.percent)
	return (
		<Card data-testid={figure.testId} data-level={level} className="py-4">
			<CardContent className="flex flex-col gap-3 px-4">
				<div className="flex items-baseline justify-between gap-3 text-sm">
					<h3 className="font-semibold">{figure.title}</h3>
					{figure.percent !== null && (
						<span className="tabular-nums text-muted-foreground">
							{fmt.percent(figure.percent)}
						</span>
					)}
				</div>
				<p className="flex flex-wrap items-baseline gap-1.5">
					<span className="text-2xl font-semibold tabular-nums">{figure.value}</span>
					<span className="text-sm text-muted-foreground">{figure.unit}</span>
				</p>
				{figure.percent !== null && (
					<div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
						<div
							className={cn('h-full rounded-full', BAR_FILL[level])}
							style={{ width: `${Math.min(100, Math.max(2, figure.percent))}%` }}
						/>
					</div>
				)}
				{figure.peak && <p className="text-xs text-muted-foreground">{figure.peak}</p>}
				{figure.note && (
					<p
						className="text-xs text-muted-foreground"
						data-testid="server-metrics-network-capacity"
					>
						{figure.note}
					</p>
				)}
			</CardContent>
		</Card>
	)
}
