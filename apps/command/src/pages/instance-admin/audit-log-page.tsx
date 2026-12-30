import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { InlineSelect } from './inline-select'
import { useRegistryColumns } from './registry-columns'

const key = 'instanceAdmin.audit'
// Hours; '' = all time, the register's retention being indefinite.
const WINDOWS = [
	['', 'windowAll'],
	['24', 'window24h'],
	['168', 'window7d'],
	['720', 'window30d'],
] as const

// The Registre d'instance (ex « Journal d'audit »), in the shared table: the
// Instance Managers' sensitive actions, newest first, filtered by actor and period.
export function AuditLogPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [actorUserId, setActorUserId] = useState('')
	const [windowValue, setWindowValue] = useState('')

	const query = useInfiniteQuery(
		trpc.instanceAdmin.listAuditLog.infiniteQueryOptions(
			{
				actorUserId: actorUserId || undefined,
				windowHours: windowValue ? Number(windowValue) : undefined,
				limit: 50,
			},
			{
				getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
				placeholderData: keepPreviousData,
			},
		),
	)
	const rows = useMemo(() => query.data?.pages.flatMap((page) => page.rows) ?? [], [query.data])

	// The actors seen across every load, so the filter keeps all of them once one is chosen (the
	// query then returns only that actor's rows). Only grows.
	const [actors, setActors] = useState<{ id: string; name: string | null }[]>([])
	useEffect(() => {
		setActors((prev) => {
			const seen = new Map(prev.map((a) => [a.id, a.name]))
			for (const row of rows)
				if (!seen.has(row.actorUserId)) seen.set(row.actorUserId, row.actorName)
			return seen.size === prev.length ? prev : [...seen].map(([id, name]) => ({ id, name }))
		})
	}, [rows])

	const columns = useRegistryColumns()

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader title={t('instanceAdmin.nav.registry')} />
			<FilterBar
				selects={
					<>
						<InlineSelect
							label={t(`${key}.filterActor`)}
							value={actorUserId}
							onChange={setActorUserId}
							options={[
								['', t(`${key}.allActors`)],
								...actors.map((actor) => [actor.id, actor.name ?? actor.id] as const),
							]}
						/>
						<InlineSelect
							label={t(`${key}.filterWindow`)}
							value={windowValue}
							onChange={setWindowValue}
							options={WINDOWS.map(([value, label]) => [value, t(`${key}.${label}`)] as const)}
						/>
					</>
				}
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
