import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { type FreshnessTier, TRACKER_TIERS, filterTrackers } from '@/lib/filter-trackers'
import { TRACKER_FRESHNESS_REFRESH_INTERVAL_MS, trackerKey } from '@/lib/tracker-freshness'
import { useTRPC } from '@/lib/trpc'
import { useShowMore } from '@/lib/use-show-more'

import { FieldUsageCard } from './field-usage-card'
import { TrackerMenu, useTrackerColumns } from './tracker-columns'

const routeApi = getRouteApi('/app-layout/instance-admin/field-supervision/')
const key = 'instanceAdmin.supervision'

type Filter = { organizationId?: string; operationId?: string; tier?: FreshnessTier }

// Dedupe {id,name} pairs keeping the first seen, for the selects: only the
// Organisations and Operations present in the list appear.
function uniqueById(pairs: { id: string; name: string }[]): { id: string; name: string }[] {
	const seen = new Map<string, string>()
	for (const pair of pairs) if (!seen.has(pair.id)) seen.set(pair.id, pair.name)
	return [...seen].map(([id, name]) => ({ id, name }))
}

// Laid out as mockup admin-08: the App Terrain usage, then every
// Tracker with an active assignment on an open Operation, silent ones first (server
// order). The filters live in the address so they survive a visit to a
// Tracker's detail; `replace` because a filter is not a stop worth a Back press.
export function FieldSupervisionPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const organizationSelectId = useId()
	const operationSelectId = useId()
	const columns = useTrackerColumns()
	const { data, isLoading } = useQuery(
		trpc.instanceAdmin.listTrackerFreshness.queryOptions(undefined, {
			refetchInterval: TRACKER_FRESHNESS_REFRESH_INTERVAL_MS,
		}),
	)
	const { organizationId, operationId, tier } = routeApi.useSearch()
	function setFilter(next: Filter) {
		navigate({ to: '.', search: (prev) => ({ ...prev, ...next }), replace: true })
	}

	const rows = useMemo(() => data ?? [], [data])
	const organizations = useMemo(
		() => uniqueById(rows.map((r) => ({ id: r.organizationId, name: r.organizationName }))),
		[rows],
	)
	// The Opération list follows the chosen Organisation, so no pair matches nothing.
	const operations = useMemo(
		() =>
			uniqueById(
				rows
					.filter((r) => !organizationId || r.organizationId === organizationId)
					.map((r) => ({ id: r.operationId, name: r.operationName })),
			),
		[rows, organizationId],
	)
	const filtered = filterTrackers(rows, { organizationId, operationId, tier })
	// A busy instance has thousands of Trackers: a hundred rows at a time.
	const shown = useShowMore(filtered.rows)

	const select = (
		id: string,
		label: string,
		value: string | undefined,
		allLabel: string,
		options: { id: string; name: string }[],
		onChange: (value: string | undefined) => void,
	) => (
		<div className="flex items-center gap-2 text-sm">
			<label htmlFor={id} className="text-muted-foreground">
				{label}
			</label>
			<Select
				id={id}
				value={value ?? ''}
				onChange={(event) => onChange(event.target.value || undefined)}
				className="w-44 text-foreground"
			>
				<option value="">{allLabel}</option>
				{options.map((option) => (
					<option key={option.id} value={option.id}>
						{option.name}
					</option>
				))}
			</Select>
		</div>
	)

	return (
		<section className="flex flex-col gap-4">
			<FieldUsageCard />
			<h2 className="mt-2 flex items-baseline gap-2 text-lg font-semibold">
				{t(`${key}.title`)}
				<span className="text-sm font-normal tabular-nums text-muted-foreground">
					{rows.length}
				</span>
			</h2>
			<FilterBar
				chipsLabel={t(`${key}.tierFilterLabel`)}
				chips={[
					{
						key: 'all',
						label: t(`${key}.allTiers`),
						count: filtered.total,
						active: !tier,
						onSelect: () => setFilter({ tier: undefined }),
					},
					...TRACKER_TIERS.map((value) => ({
						key: value,
						label: t(`${key}.tier.${value}`),
						count: filtered.counts[value],
						active: tier === value,
						onSelect: () => setFilter({ tier: value }),
					})),
				]}
				trailing={
					<>
						{select(
							organizationSelectId,
							t(`${key}.filterOrganization`),
							organizationId,
							t(`${key}.allOrganizations`),
							organizations,
							(next) => setFilter({ organizationId: next, operationId: undefined }),
						)}
						{select(
							operationSelectId,
							t(`${key}.filterOperation`),
							operationId,
							t(`${key}.allOperations`),
							operations,
							(next) => setFilter({ operationId: next }),
						)}
					</>
				}
			/>

			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={shown.visible}
					rowKey={trackerKey}
					empty={t(`${key}.empty`)}
					actions={(row) => <TrackerMenu row={row} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}
			{shown.hasMore && (
				<Button variant="outline" size="sm" className="self-center" onClick={shown.showMore}>
					{t('instanceAdmin.table.showMore')}
				</Button>
			)}
		</section>
	)
}
