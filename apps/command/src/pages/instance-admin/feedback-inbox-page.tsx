import type { FeedbackStatus } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FilterBar } from '@/components/filter-bar'
import { Card } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { AdminPageHeader } from './admin-page-header'
import { formatAgo } from './admin-pills'
import { FeedbackDetail, FeedbackKindBadge, platformLine } from './feedback-detail'

const routeApi = getRouteApi('/app-layout/instance-admin/journal/feedback')
const key = 'instanceAdmin.feedback'
const STATUSES = ['new', 'archived'] as const satisfies readonly FeedbackStatus[]

// List and detail side by side (mockup admin-09): the reports sent
// from both apps, « À trier » or « Archivés ». The chosen one opens on the right, the first of
// the list by default. GitHub is where a report becomes an issue; its number is noted here.
export function FeedbackInboxPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	// `open`: pre-selects a report from the overview card's "Ouvrir" link.
	const { open } = routeApi.useSearch()
	const [status, setStatus] = useState<FeedbackStatus>('new')
	const [chosenId, setChosenId] = useState<string | null>(open ?? null)

	const { data: items, isLoading } = useQuery(trpc.feedback.list.queryOptions({ status }))
	// The same query as the menu's count, so the title and the menu agree.
	const toSort = useQuery(trpc.feedback.list.queryOptions({ status: 'new' })).data?.length
	// Once archived, a report leaves the list and the next one opens.
	// A report opened by its link stays open even when it is not in the list shown.
	const selectedId =
		items?.find((item) => item.id === chosenId)?.id ??
		(chosenId && chosenId === open ? chosenId : undefined) ??
		items?.[0]?.id ??
		null

	return (
		<>
			<AdminPageHeader
				title={t('instanceAdmin.nav.feedback')}
				count={toSort ? t(`${key}.toSortCount`, { count: toSort }) : undefined}
			/>
			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
				<Card className="gap-0 overflow-hidden p-0">
					<FilterBar
						className="border-b p-3"
						chipsLabel={t(`${key}.filterStatus`)}
						chips={STATUSES.map((value) => ({
							key: value,
							label: t(`${key}.statusChip.${value}`),
							count: value === 'new' ? toSort : undefined,
							active: status === value,
							onSelect: () => {
								setStatus(value)
								setChosenId(null)
							},
						}))}
					/>
					{isLoading ? (
						<p className="p-4 text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
					) : !items?.length ? (
						<p className="p-4 text-sm text-muted-foreground">{t(`${key}.empty`)}</p>
					) : (
						<ul className="divide-y">
							{items.map((item) => (
								<li key={item.id}>
									<button
										type="button"
										aria-current={item.id === selectedId}
										onClick={() => setChosenId(item.id)}
										className={cn(
											'flex w-full flex-col gap-1.5 border-l-4 border-transparent px-4 py-3 text-left text-sm hover:bg-muted',
											item.id === selectedId && 'border-primary',
										)}
									>
										<span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
											<FeedbackKindBadge kind={item.kind} />
											{[
												t(`${key}.appShort.${item.app}`),
												platformLine(t, item),
												formatAgo(t, item.createdAt),
											].join(' · ')}
											{item.githubIssueNumber != null && (
												<span className="font-mono">#{item.githubIssueNumber}</span>
											)}
										</span>
										<span className="line-clamp-2">{item.body}</span>
									</button>
								</li>
							))}
						</ul>
					)}
				</Card>
				{selectedId && <FeedbackDetail id={selectedId} />}
			</div>
		</>
	)
}
