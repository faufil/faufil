import { ScrollText } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { groupJournalEntriesByDay } from './journal-day-groups'
import { JournalEntryRow, type LogEntryRow } from './journal-entry-row'

// The Journal's scrolling list and its other states. `isLoading` (no answer
// yet) and `isStale` (the previous answer kept while a new filter is on its way) are
// told apart from an empty answer: « aucun résultat » only follows the server's reply.
export function JournalEntryList({
	entries,
	liveIds,
	locale,
	isError,
	isLoading,
	isStale,
	filterIsActive,
	onRetry,
	onReset,
}: {
	entries: LogEntryRow[]
	liveIds: ReadonlySet<string>
	locale: string
	isError: boolean
	isLoading: boolean
	isStale: boolean
	filterIsActive: boolean
	onRetry: () => void
	onReset: () => void
}) {
	const { t } = useTranslation()
	const groups = useMemo(() => groupJournalEntriesByDay(entries, locale), [entries, locale])

	return (
		<div className="flex-1 overflow-y-auto px-3 py-3">
			{isError ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 text-center">
					<QueryState isError onRetry={onRetry} errorLabel={t('workspace.journal.loadError')} />
				</div>
			) : isLoading || (isStale && entries.length === 0) ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 text-center">
					<QueryState
						isLoading
						isError={false}
						onRetry={onRetry}
						loadingLabel={t('workspace.journal.loading')}
						errorLabel={t('workspace.journal.loadError')}
					/>
				</div>
			) : entries.length === 0 ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 text-center">
					<ScrollText className="size-6 text-muted-foreground" />
					{filterIsActive ? (
						<>
							<p className="text-sm text-muted-foreground">
								{t('workspace.journal.emptyFiltered')}
							</p>
							<Button variant="outline" size="sm" onClick={onReset}>
								{t('workspace.journal.filter.reset')}
							</Button>
						</>
					) : (
						<p className="text-sm text-muted-foreground">{t('workspace.journal.empty')}</p>
					)}
				</div>
			) : (
				<div
					aria-busy={isStale}
					className={cn('flex flex-col gap-3 transition-opacity', isStale && 'opacity-50')}
				>
					{groups.map((group) => (
						<div key={group.key} className="flex flex-col gap-0.5">
							<div className="sticky top-0 z-10 bg-background/95 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur first-letter:uppercase">
								{group.label}
							</div>
							{group.items.map((entry) => (
								<JournalEntryRow
									key={entry.id}
									entry={entry}
									locale={locale}
									isLive={liveIds.has(entry.id)}
									t={t}
								/>
							))}
						</div>
					))}
				</div>
			)}
		</div>
	)
}
