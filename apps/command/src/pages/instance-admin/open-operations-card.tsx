import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
import { useTRPC } from '@/lib/trpc'

import { useOperationColumns } from './operation-columns'

// The same 30 s cadence as the rest of the Vue d'ensemble.
const OPEN_OPERATIONS_REFRESH_INTERVAL_MS = 30_000
const OVERVIEW_ROW_LIMIT = 6

// « Opérations ouvertes », last block of the Vue d'ensemble (mockup 01-main): the six open
// Operations with the most recent activity, in the columns of the Opérations page.
export function OpenOperationsCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const columns = useOperationColumns()
	const { data, isLoading } = useQuery(
		trpc.instanceAdmin.listOperations.queryOptions(
			{ status: 'ACTIVE', sort: 'activity', limit: OVERVIEW_ROW_LIMIT },
			{ refetchInterval: OPEN_OPERATIONS_REFRESH_INTERVAL_MS },
		),
	)
	const key = 'instanceAdmin.overview.openOperations'

	return (
		<section data-testid="open-operations-card" className="flex flex-col gap-3">
			<div className="flex items-baseline gap-3">
				<h2 className="text-lg font-semibold">{t(`${key}.title`)}</h2>
				{data && (
					<span className="text-sm text-muted-foreground tabular-nums">
						{data.statusCounts.ACTIVE}
					</span>
				)}
				<Link
					to="/instance-admin/operations"
					className="ml-auto text-sm text-primary underline underline-offset-4"
				>
					{t(`${key}.seeAll`)}
				</Link>
			</div>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={data?.rows ?? []}
					rowKey={(row) => row.id}
					empty={t(`${key}.empty`)}
				/>
			)}
		</section>
	)
}
