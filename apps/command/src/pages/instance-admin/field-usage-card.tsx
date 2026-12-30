import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Card } from '@/components/ui/card'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { FieldUsageVersions, HelpLabel } from './field-usage-versions'
import { BandCell } from './instance-stats-tiles-card'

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

// A band of three numbers, then the versions in bars (mockup admin-08): how many people use
// the App Terrain, for what, and on which version. Totals only: no one is named.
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

	return (
		<div className="grid gap-3 lg:grid-cols-[3fr_1fr]">
			<Card className="grid gap-0 divide-y py-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
				<BandCell
					testId="field-usage-people"
					label={t(`${key}.people`)}
					value={data.people.last30Days}
					line={t(`${key}.peopleWeek`, { count: data.people.last7Days })}
				/>
				<BandCell
					testId="field-usage-solo-outings"
					label={t(`${key}.soloOutings`)}
					value={solo.real + solo.training}
					line={
						solo.training > 0
							? t(`${key}.periodTraining`, { count: solo.training })
							: t(`${key}.period`)
					}
				/>
				<BandCell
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
					line={t(`${key}.alertsTraining`, { count: alertsTraining })}
				/>
			</Card>
			<FieldUsageVersions versions={versionsByUse(data.versions).slice(0, 4)} />
		</div>
	)
}
