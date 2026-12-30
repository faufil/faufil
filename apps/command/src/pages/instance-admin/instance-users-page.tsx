import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'
import type { InstanceUserView } from '@faufil/domain'

import { AdminPageHeader } from './admin-page-header'
import { useManagerRoleDialog } from './manager-role-dialog'
import { UserMenu, useUserColumns } from './user-columns'

const routeApi = getRouteApi('/app-layout/instance-admin/users/')
const VIEWS = ['all', 'managers', 'absent', 'agents'] as const satisfies readonly InstanceUserView[]
const key = 'instanceAdmin.users'

// In the shared table (mockup admin-06): every user of
// the instance, searched by name or e-mail on the server, with the Gestionnaires
// d'instance, the people absent for 15 days and the Agents as views. The view lives in
// the address so the « À traiter » signal can open it. The list is not audited (a
// directory names no one consulted); opening a fiche is.
export function InstanceUsersPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const { view = 'all' } = routeApi.useSearch()
	const [search, setSearch] = useState('')
	const columns = useUserColumns()
	const managerRole = useManagerRoleDialog()

	const query = useInfiniteQuery(
		trpc.instanceAdmin.listUsers.infiniteQueryOptions(
			{ q: search.trim() || undefined, view, limit: 50 },
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				placeholderData: keepPreviousData,
			},
		),
	)
	const rows = useMemo(() => query.data?.pages.flatMap((page) => page.rows) ?? [], [query.data])
	const counts = query.data?.pages[0]?.viewCounts

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader title={t('instanceAdmin.nav.users')} count={counts?.all} />
			<FilterBar
				search={{ value: search, onChange: setSearch, placeholder: t(`${key}.searchPlaceholder`) }}
				chipsLabel={t(`${key}.viewsLabel`)}
				chips={VIEWS.map((value) => ({
					key: value,
					label: t(`${key}.view.${value}`),
					count: counts?.[value],
					active: view === value,
					onSelect: () =>
						navigate({
							to: '.',
							search: { view: value === 'all' ? undefined : value },
							replace: true,
						}),
				}))}
			/>

			{query.isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={rows}
					rowKey={(row) => row.id}
					empty={t(`${key}.empty`)}
					actions={(row) => <UserMenu row={row} onManagerRole={managerRole.open} />}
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
			{managerRole.dialog}
		</section>
	)
}
