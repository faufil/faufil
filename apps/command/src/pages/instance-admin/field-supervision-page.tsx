import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { CircleHelp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { type FreshnessTier, TRACKER_TIERS, filterTrackers } from '@/lib/filter-trackers'
import { groupTrackersByOperation, matchesTrackerSearch } from '@/lib/group-trackers'
import { TRACKER_FRESHNESS_REFRESH_INTERVAL_MS } from '@/lib/tracker-freshness'
import { useTRPC } from '@/lib/trpc'
import { useShowMore } from '@/lib/use-show-more'

import { AdminPageHeader } from './admin-page-header'
import { FieldAbsentees } from './field-absentees'
import { FieldUsageCard } from './field-usage-card'
import { useTrackerColumns } from './tracker-columns'
import { TrackerFilterSelect } from './tracker-filter-select'
import { TrackerGroupSection } from './tracker-group'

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

// Laid out as mockup admin-08: the App Terrain usage, then every Tracker with an active
// assignment on an open Operation, one group per Operation. The filters live in the address
// so they survive a visit to a Tracker's detail; `replace` because a filter is not a stop
// worth a Back press. The open groups are kept by Operation, so the 15 s refresh closes none.
export function FieldSupervisionPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const columns = useTrackerColumns()
	const [search, setSearch] = useState('')
	const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set())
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
	const filtered = useMemo(
		() =>
			filterTrackers(
				rows.filter((row) => matchesTrackerSearch(row, search)),
				{ organizationId, operationId, tier },
			),
		[rows, organizationId, operationId, tier, search],
	)
	const groups = useMemo(() => groupTrackersByOperation(filtered.rows), [filtered.rows])
	// A busy instance has thousands of Trackers: a hundred groups at a time.
	const shown = useShowMore(groups)

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader title={t('instanceAdmin.nav.field')} />
			<FieldUsageCard />
			<h2 className="mt-2 flex items-center gap-2 text-lg font-semibold">
				{t(`${key}.title`)}
				<span className="text-sm font-normal tabular-nums text-muted-foreground">
					{rows.length}
				</span>
				<Tooltip>
					<TooltipTrigger asChild>
						<button
							type="button"
							aria-label={t(`${key}.titleHelp`)}
							className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
						>
							<CircleHelp className="size-4" aria-hidden />
						</button>
					</TooltipTrigger>
					<TooltipContent>{t(`${key}.titleHelp`)}</TooltipContent>
				</Tooltip>
			</h2>
			<FilterBar
				search={{ value: search, onChange: setSearch, placeholder: t(`${key}.search`) }}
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
						<TrackerFilterSelect
							label={t(`${key}.filterOrganization`)}
							value={organizationId}
							allLabel={t(`${key}.allOrganizations`)}
							options={organizations}
							onChange={(next) => setFilter({ organizationId: next, operationId: undefined })}
						/>
						<TrackerFilterSelect
							label={t(`${key}.filterOperation`)}
							value={operationId}
							allLabel={t(`${key}.allOperations`)}
							options={operations}
							onChange={(next) => setFilter({ operationId: next })}
						/>
					</>
				}
			/>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : groups.length === 0 ? (
				<p className="text-sm text-muted-foreground italic">{t(`${key}.empty`)}</p>
			) : (
				shown.visible.map((group) => (
					<TrackerGroupSection
						key={group.operationId}
						group={group}
						columns={columns}
						// Filtering on one Operation shows all of it.
						open={Boolean(operationId) || openGroups.has(group.operationId)}
						onOpen={() => setOpenGroups((prev) => new Set(prev).add(group.operationId))}
					/>
				))
			)}
			{shown.hasMore && (
				<Button variant="outline" size="sm" className="self-center" onClick={shown.showMore}>
					{t('instanceAdmin.table.showMore')}
				</Button>
			)}
			<FieldAbsentees search={search} />
		</section>
	)
}
