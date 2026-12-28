import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionHeader } from '@/components/section-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { JournalAuthor } from './admin-person'
import {
	JournalFilterControls,
	toInstanceJournalFilter,
	useJournalFilterState,
} from './journal-filter-controls'

const routeApi = getRouteApi('/app-layout/instance-admin/operations/$operationId/journal')

// An Instance Manager's complete read of one Operation's Journal: no
// visibility filter (unlike `logEntry.list`), cursor-paginated rather than capped at 200 rows.
// Read-only: the platform role is granted no write.
export function InstanceOperationJournalPage() {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const { operationId } = routeApi.useParams()

	const { data: operation } = useQuery(
		trpc.instanceAdmin.getOperation.queryOptions({ operationId }),
	)

	const [filterState, setFilterState] = useJournalFilterState()
	const filter = useMemo(() => toInstanceJournalFilter(filterState), [filterState])

	const query = useInfiniteQuery(
		trpc.instanceAdmin.getOperationJournal.infiniteQueryOptions(
			{ operationId, filter, limit: 50 },
			{ getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
		),
	)
	const rows = useMemo(() => query.data?.pages.flatMap((page) => page.rows) ?? [], [query.data])

	return (
		<section className="flex flex-col gap-3">
			<Link
				to="/instance-admin/operations/$operationId"
				params={{ operationId }}
				className="w-fit text-sm text-muted-foreground hover:text-foreground"
			>
				{t('instanceAdmin.journal.back')}
			</Link>
			<SectionHeader
				title={t('instanceAdmin.journal.title', { name: operation?.name ?? operationId })}
				level="section"
			/>
			<p className="text-sm text-muted-foreground">{t('instanceAdmin.journal.subtitle')}</p>

			<JournalFilterControls
				idPrefix="journal-filter"
				i18nPrefix="instanceAdmin.journal"
				state={filterState}
				onChange={setFilterState}
			/>

			{query.isLoading ? (
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.journal.loading')}</p>
			) : rows.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.journal.empty')}</p>
			) : (
				<div className="overflow-x-auto">
					<div className="grid min-w-[820px] grid-cols-[auto_auto_auto_1fr_auto] gap-x-4 gap-y-1.5 text-sm">
						{(['date', 'level', 'kind', 'content', 'author'] as const).map((col) => (
							<div key={col} className="pb-1 font-medium text-muted-foreground">
								{t(`instanceAdmin.journal.columns.${col}`)}
							</div>
						))}
						{rows.map((row) => (
							<div key={row.id} className="contents">
								<div className="whitespace-nowrap text-muted-foreground">
									{new Date(row.createdAt).toLocaleString(i18n.language)}
								</div>
								<div>
									{row.level ? (
										<Badge variant="secondary">{t(`workspace.journal.level.${row.level}`)}</Badge>
									) : (
										'—'
									)}
								</div>
								<div className="whitespace-nowrap text-muted-foreground">
									{t(`workspace.journal.kind.${row.kind}`)}
								</div>
								<div className="min-w-0 truncate">{row.content}</div>
								<div className="min-w-0 text-muted-foreground">
									<JournalAuthor entry={row} />
								</div>
							</div>
						))}
					</div>
				</div>
			)}

			{query.hasNextPage && (
				<Button
					variant="outline"
					size="sm"
					className="self-center"
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
				>
					{query.isFetchingNextPage
						? t('instanceAdmin.journal.loading')
						: t('instanceAdmin.journal.loadMore')}
				</Button>
			)}
		</section>
	)
}
