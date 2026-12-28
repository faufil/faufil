import { useTranslation } from 'react-i18next'

import { MetricCurve } from './metric-curve'
import {
	type ServerMetricsData,
	type ServerMetricsPoint,
	useCurveAxes,
} from './server-metrics-axes'
import { CurveCard, gb, mb, percent } from './server-metrics-shared'

const k = 'instanceAdmin.server.navis'
const round = (value: number | null, digits = 0, locale?: string) =>
	value === null ? '–' : value.toLocaleString(locale, { maximumFractionDigits: digits })

interface Figure {
	id: string
	pick: (point: ServerMetricsPoint) => number | null
	format: (value: number | null) => string
	current?: string
}

// In cards (mockup admin-11) — « Faufil »: what Faufil itself consumes and
// suffers (API, database), each figure with its current value and its curve, then the
// services. It reads the same points as the Machine cards, measured or not.
export function NavisBlock({ data }: { data: ServerMetricsData }) {
	const { t, i18n } = useTranslation()
	const axesFor = useCurveAxes(data)
	const last = data.points[data.points.length - 1]
	const lng = i18n.language
	const num = (v: number | null) => round(v, 0, lng)
	const ms = (v: number | null) => t(`${k}.axis.ms`, { value: num(v) })
	const size = (v: number | null) => t('instanceAdmin.server.axis.gb', { value: gb(v, lng) })
	const dbOpen = last && { open: num(last.dbConnections), max: num(last.dbMaxConnections) }
	const figures: Figure[] = [
		{ id: 'requests', pick: (p) => p.requestsPerMin, format: num },
		{ id: 'errors', pick: (p) => p.errors5xxPerMin, format: (v) => round(v, 1, lng) },
		{ id: 'latency', pick: (p) => p.latencyP95Ms, format: ms },
		{ id: 'realtime', pick: (p) => p.realtimeConnections, format: num },
		{ id: 'dbSize', pick: (p) => p.dbSizeBytes, format: size },
		{
			id: 'dbConnections',
			pick: (p) => p.dbConnections,
			format: num,
			current: dbOpen && t(`${k}.dbConnectionsOf`, dbOpen),
		},
		{ id: 'positions', pick: (p) => p.positionsPerMin, format: num },
	]

	return (
		<section className="flex flex-col gap-3" data-testid="server-metrics-navis">
			<h2 className="text-lg font-semibold">{t(`${k}.title`)}</h2>
			{!last ? (
				<p className="text-sm text-muted-foreground">{t(`${k}.noData`)}</p>
			) : (
				<>
					<div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] items-start gap-3">
						{figures.map(({ id, pick, format, current }) => {
							const values = data.points.map(pick)
							return (
								<CurveCard
									key={id}
									testId={`server-metrics-navis-${id}`}
									title={t(`${k}.figures.${id}`)}
									value={current ?? format(pick(last))}
								>
									<MetricCurve
										label={t(`${k}.figures.${id}`)}
										points={values}
										axes={axesFor(values, null, (v) => format(v))}
									/>
								</CurveCard>
							)
						})}
					</div>
					<ServicesCard data={data} last={last} />
				</>
			)}
		</section>
	)
}

function ServicesCard({ data, last }: { data: ServerMetricsData; last: ServerMetricsPoint }) {
	const { t } = useTranslation()
	const s = `${k}.services`
	const summary = data.navisServices
	// The latest point that carried the services: one failed read must not blank the card.
	const services = [...data.points].reverse().find((p) => p.services)?.services ?? null
	const names = Object.keys(services ?? {}).sort()
	const total = summary.total
	return (
		<CurveCard testId="server-metrics-navis-services" title={t(`${s}.title`)} value="">
			{!summary.available || !services ? (
				<p className="text-sm text-muted-foreground" data-testid="server-metrics-navis-unavailable">
					{t(summary.configured ? `${s}.unreadable` : `${s}.unavailable`)}
				</p>
			) : (
				<>
					<ul className="flex flex-col divide-y text-sm">
						{names.map((name) => {
							const usage = services[name]
							return (
								<li
									key={name}
									className="flex flex-wrap justify-between gap-x-3 py-1.5"
									data-testid={`server-metrics-navis-service-${name}`}
								>
									<span className="font-mono text-xs">{name}</span>
									<span className="tabular-nums text-muted-foreground">
										{t(`${s}.usage`, {
											mem: mb(usage?.memBytes ?? null),
											cpu: usage?.cpuCores == null ? '–' : usage.cpuCores.toFixed(2),
										})}
										{' · '}
										{t(`${s}.restarts`, { count: summary.restarts[name] ?? 0 })}
									</span>
								</li>
							)
						})}
					</ul>
					<p className="text-xs text-muted-foreground" data-testid="server-metrics-navis-share">
						{total && last.memUsedBytes !== null && last.cpuCoresUsed !== null
							? t(`${s}.share`, {
									mem: percent(total.memBytes, last.memUsedBytes),
									cpu: percent(total.cpuCores, last.cpuCoresUsed),
								})
							: t(`${s}.shareUnknown`)}
					</p>
				</>
			)}
		</CurveCard>
	)
}
