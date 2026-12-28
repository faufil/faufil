import { SERVER_METRICS_PERIODS, type ServerMetricsPeriod } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { serverHealthSummary } from '@/lib/server-health-summary'
import { cn } from '@/lib/utils'

import type { ServerMetricsData } from './server-metrics-axes'

const key = 'instanceAdmin.server'

// (mockup admin-11) — « Tout va bien », else the first problem, at the top of Santé.
function HealthSentence({ data }: { data: ServerMetricsData }) {
	const { t } = useTranslation()
	const summary = serverHealthSummary(data)
	if (!summary) return null
	if (summary.kind === 'load') {
		return (
			<p className="font-medium text-destructive">
				{t(`${key}.summary.load.${summary.resource}`, { percent: summary.percent })}
			</p>
		)
	}
	if (summary.kind === 'diskFullSoon') {
		return (
			<p className="font-medium text-destructive">
				{t(`${key}.summary.diskFullIn`, { count: summary.diskDays })}
			</p>
		)
	}
	return (
		<p className="text-muted-foreground">
			{t(`${key}.summary.ok`)}
			{summary.diskDays !== null &&
				` ${t(`${key}.summary.diskFullIn`, { count: summary.diskDays })}`}
		</p>
	)
}

export function ServerHealthLine({
	data,
	period,
	onPeriod,
}: {
	data: ServerMetricsData | undefined
	period: ServerMetricsPeriod
	onPeriod: (period: ServerMetricsPeriod) => void
}) {
	const { t } = useTranslation()
	return (
		<div
			className="flex flex-wrap items-center justify-between gap-3 text-sm"
			data-testid="server-health-line"
		>
			{data ? <HealthSentence data={data} /> : <span />}
			{/* biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset */}
			<div
				role="group"
				aria-label={t(`${key}.period`)}
				className="inline-flex rounded-lg bg-muted p-1"
			>
				{SERVER_METRICS_PERIODS.map((value) => (
					<button
						key={value}
						type="button"
						aria-pressed={value === period}
						data-testid={`server-metrics-period-${value}`}
						onClick={() => onPeriod(value)}
						className={cn(
							'min-h-8 rounded-md px-3 text-sm text-muted-foreground hover:text-foreground',
							value === period && 'bg-background font-medium text-foreground shadow-sm',
						)}
					>
						{t(`${key}.periods.${value}`)}
					</button>
				))}
			</div>
		</div>
	)
}
