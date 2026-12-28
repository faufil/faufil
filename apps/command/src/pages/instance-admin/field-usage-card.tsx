import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { Tile } from './instance-stats-tiles-card'

// Totals over 30 days, so a slow refresh is enough.
const FIELD_USAGE_REFRESH_INTERVAL_MS = 5 * 60_000
const key = 'instanceAdmin.supervision.usage'

type FieldUsage = RouterOutputs['instanceAdmin']['getFieldUsage']

// One line per app version, Android and iPhone added together, most used first.
export function versionsByUse(versions: FieldUsage['versions']) {
	const people = new Map<string, number>()
	for (const row of versions)
		people.set(row.appVersion, (people.get(row.appVersion) ?? 0) + row.people)
	return [...people]
		.map(([version, count]) => ({ version, count }))
		.sort(
			(a, b) => b.count - a.count || b.version.localeCompare(a.version, 'en', { numeric: true }),
		)
}

// Four tiles (mockup admin-08): how many people use the App Terrain,
// for what, and on which version. Totals only: no person or Organization is named.
export function FieldUsageCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data, isError } = useQuery(
		trpc.instanceAdmin.getFieldUsage.queryOptions(undefined, {
			refetchInterval: FIELD_USAGE_REFRESH_INTERVAL_MS,
		}),
	)

	if (!data) {
		return (
			<p className="text-sm text-muted-foreground">
				{t(isError ? `${key}.loadError` : 'instanceAdmin.supervision.loading')}
			</p>
		)
	}

	const solo = data.soloOutings
	const alertsReal = data.alerts.reduce((sum, row) => sum + row.real, 0)
	const alertsTraining = data.alerts.reduce((sum, row) => sum + row.training, 0)
	const [top, ...others] = versionsByUse(data.versions)
	const versionLine = (row: { version: string; count: number }) =>
		t(`${key}.version`, { version: row.version, count: row.count })

	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
			<Tile
				testId="field-usage-people"
				label={t(`${key}.people`)}
				value={data.people.last30Days}
				bottomLine={t(`${key}.peopleWeek`, { count: data.people.last7Days })}
				bottomLineClassName="text-muted-foreground"
			/>
			<Tile
				testId="field-usage-solo-outings"
				label={t(`${key}.soloOutings`)}
				value={solo.real + solo.training}
				bottomLine={
					solo.training > 0
						? t(`${key}.periodTraining`, { count: solo.training })
						: t(`${key}.period`)
				}
				bottomLineClassName="text-muted-foreground"
			/>
			<Tile
				testId="field-usage-alerts"
				label={
					<HelpLabel
						label={t(`${key}.alerts`)}
						help={data.alerts.map((row) =>
							t(`${key}.alertsByCause`, {
								cause: t(`workspace.alerts.cause.${row.cause}`),
								real: row.real,
								training: row.training,
							}),
						)}
					/>
				}
				value={alertsReal + alertsTraining}
				bottomLine={t(`${key}.alertsTraining`, { count: alertsTraining })}
				bottomLineClassName="text-muted-foreground"
			/>
			<Tile
				testId="field-usage-versions"
				label={<HelpLabel label={t(`${key}.versions`)} help={[t(`${key}.oldVersions`)]} />}
				value={top ? versionLine(top) : '—'}
				bottomLine={
					top ? others.slice(0, 3).map(versionLine).join(' · ') : t(`${key}.versionsEmpty`)
				}
				bottomLineClassName="text-muted-foreground"
			/>
		</div>
	)
}

// A tile title whose detail opens in a tooltip.
function HelpLabel({ label, help }: { label: string; help: string[] }) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				{/* biome-ignore lint/a11y/noNoninteractiveTabindex: focusable so the keyboard reaches the tooltip */}
				<span tabIndex={0} className="w-fit cursor-help">
					{label}
				</span>
			</TooltipTrigger>
			<TooltipContent>
				{help.map((line) => (
					<p key={line}>{line}</p>
				))}
			</TooltipContent>
		</Tooltip>
	)
}
