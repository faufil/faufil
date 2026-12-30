import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import {
	type ActionsFilterState,
	DEFAULT_ACTIONS_FILTER,
	toActionsQuery,
} from '@/lib/instance-actions-filter'
import { useTRPC } from '@/lib/trpc'

import { useActionColumns } from './action-columns'
import { ActionsFilterSelects, HideSessionsToggle } from './action-filters'
import { AdminPageHeader } from './admin-page-header'

const key = 'instanceAdmin.recentActions'

// In the shared table (mockup admin-10): the instance's latest
// Journal entries across every Operation, each with its Operation and Organization. The
// session starts are hidden by default (« Masquer les connexions »).
export function RecentActionsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const columns = useActionColumns()
	const [state, setState] = useState<ActionsFilterState>(DEFAULT_ACTIONS_FILTER)
	const set = (patch: Partial<ActionsFilterState>) => setState((prev) => ({ ...prev, ...patch }))
	// Computed once per change: « Aujourd'hui » must not move the query key on every render.
	const input = useMemo(() => toActionsQuery(state), [state])

	const query = useInfiniteQuery(
		trpc.instanceAdmin.listRecentActions.infiniteQueryOptions(
			{ ...input, limit: 50 },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				placeholderData: keepPreviousData,
			},
		),
	)
	const rows = useMemo(() => query.data?.pages.flatMap((page) => page.rows) ?? [], [query.data])

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader title={t('instanceAdmin.nav.actions')} />
			<FilterBar
				search={{
					value: state.q,
					onChange: (q) => set({ q }),
					placeholder: t(`${key}.searchPlaceholder`),
				}}
				selects={<ActionsFilterSelects state={state} set={set} />}
				trailing={<HideSessionsToggle state={state} set={set} />}
			/>

			{query.isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={rows}
					rowKey={(row) => row.id}
					empty={t(`${key}.empty`)}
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
