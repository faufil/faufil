import type { OperationStatus } from '@faufil/domain'
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { OperationMenu, useOperationColumns } from './operation-columns'

const routeApi = getRouteApi('/app-layout/instance-admin/operations/')
const STATUSES = ['ACTIVE', 'PREPARING', 'CLOSED'] as const satisfies readonly OperationStatus[]
type StatusFilter = OperationStatus | 'ALL'
const key = 'instanceAdmin.operations'

// Every Operation of the instance (mockup 07), searched by name, filtered by Organisation and
// status, server-paginated. Filters live in the address; without a status, the open ones.

export function InstanceOperationsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const organizationSelectId = useId()
	const { organizationId, status: statusFilter = 'ACTIVE' } = routeApi.useSearch()
	const status = statusFilter === 'ALL' ? undefined : statusFilter
	const [search, setSearch] = useState('')
	const columns = useOperationColumns()

	function setFilter(next: { organizationId?: string; status?: StatusFilter }) {
		navigate({ to: '.', search: (prev) => ({ ...prev, ...next }), replace: true })
	}

	const organizations = useQuery(trpc.instanceAdmin.listOrganizations.queryOptions())
	// One option per Organisation of the instance: built once per list, not per keystroke.
	const organizationOptions = useMemo(
		() =>
			(organizations.data ?? []).map((organization) => (
				<option key={organization.id} value={organization.id}>
					{organization.name}
				</option>
			)),
		[organizations.data],
	)
	const query = useInfiniteQuery(
		trpc.instanceAdmin.listOperations.infiniteQueryOptions(
			{ organizationId, status, search: search.trim() || undefined, limit: 50 },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				placeholderData: keepPreviousData,
			},
		),
	)
	const rows = useMemo(() => query.data?.pages.flatMap((page) => page.rows) ?? [], [query.data])
	const counts = query.data?.pages[0]?.statusCounts

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t('instanceAdmin.nav.operations')}
				count={counts && t(`${key}.openCount`, { count: counts.ACTIVE })}
			/>
			<FilterBar
				search={{
					value: search,
					onChange: setSearch,
					placeholder: t(`${key}.searchPlaceholder`),
				}}
				selects={
					<div className="flex items-center gap-2 text-sm">
						<label htmlFor={organizationSelectId} className="text-muted-foreground">
							{t(`${key}.filterOrganization`)}
						</label>
						<Select
							id={organizationSelectId}
							value={organizationId ?? ''}
							onChange={(event) => setFilter({ organizationId: event.target.value || undefined })}
							className="w-44 text-foreground"
						>
							<option value="">{t(`${key}.allOrganizations`)}</option>
							{organizationOptions}
						</Select>
					</div>
				}
				chipsLabel={t(`${key}.statusFilterLabel`)}
				chips={[
					...STATUSES.map((value) => ({
						key: value,
						label: t(`${key}.statusChip.${value}`),
						count: counts?.[value],
						active: statusFilter === value,
						onSelect: () => setFilter({ status: value }),
					})),
					{
						key: 'ALL',
						label: t(`${key}.allStatuses`),
						count: counts && counts.ACTIVE + counts.PREPARING + counts.CLOSED,
						active: statusFilter === 'ALL',
						onSelect: () => setFilter({ status: 'ALL' }),
					},
				]}
			/>

			{query.isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={rows}
					rowKey={(row) => row.id}
					empty={t(`${key}.empty`)}
					actions={(row) => <OperationMenu row={row} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}

			{query.hasNextPage && (
				<Button
					variant="outline"
					size="sm"
					className="self-center"
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
				>
					{query.isFetchingNextPage ? t(`${key}.loading`) : t(`${key}.loadMore`)}
				</Button>
			)}
		</section>
	)
}
