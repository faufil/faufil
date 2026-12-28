import type { LogEntryLevel } from '@faufil/domain'
import { Search, Send, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { JournalEntryList } from './journal-entry-list'
import { LEVELS, LEVEL_DOT, VISIBILITY_ICON } from './journal-entry-row'
import { JournalPanelHeader } from './journal-panel-header'
import { MANUAL_VISIBILITY_OPTIONS, useJournalFeed } from './use-journal-feed'

// The 5-tier TAK colour ladder (1 Blue … 5 Red). Prominence grows
// with the cran: the rail dot always carries the colour, the badge is a
// discreet tinted outline for the low crans and a solid, icon-bearing chip for
// the high ones, and crans 4/5 also get a coloured left accent on the card.
export const LEVEL_BADGE: Record<LogEntryLevel, string> = {
	'1': 'border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
	'2': 'border border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-500/15 dark:text-primary-300',
	'3': 'bg-amber-500 text-white',
	'4': 'bg-orange-500 text-white',
	'5': 'bg-red-600 text-white',
}

export function JournalPanel({
	operationId,
	canManage,
}: {
	operationId: string
	canManage: boolean
}) {
	const { t, i18n } = useTranslation()
	const locale = i18n.language
	const feed = useJournalFeed(operationId)
	const { entries, liveIds, filter, composer } = feed
	const { value: searchInput, setValue: setSearchInput } = feed.search
	const { draft, setDraft, visibility, setVisibility } = composer
	const composerLevel = composer.level
	const setComposerLevel = composer.setLevel
	const handleSend = composer.send

	return (
		<div className="flex h-full flex-col">
			<JournalPanelHeader
				operationId={operationId}
				canManage={canManage}
				filter={filter}
				locale={locale}
			/>

			<div className="relative border-b px-3 py-2">
				<Search className="pointer-events-none absolute top-1/2 left-5.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
				<Input
					value={searchInput}
					onChange={(event) => setSearchInput(event.target.value)}
					placeholder={t('workspace.journal.search.placeholder')}
					aria-label={t('workspace.journal.search.placeholder')}
					className="pr-7 pl-7 text-sm"
				/>
				{searchInput && (
					<button
						type="button"
						onClick={() => setSearchInput('')}
						aria-label={t('workspace.journal.search.clear')}
						className="absolute top-1/2 right-5.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
					>
						<X className="size-3.5" />
					</button>
				)}
			</div>

			<JournalEntryList
				entries={entries}
				liveIds={liveIds}
				locale={locale}
				isError={feed.history.isError}
				isLoading={feed.history.isPending}
				isStale={feed.history.isStale}
				filterIsActive={filter.isActive}
				onRetry={feed.history.refetch}
				onReset={filter.reset}
			/>

			{/* Write access is Admin/Éditeur only (server-gated too, this just
			   avoids showing a composer that would 403 on submit) — reading stays
			   open to every role, filtered server-side by visibility. No edit/delete
			   affordance on a sent entry: log-entry.ts's router has no such
			   endpoint to call, immutability isn't a UI-only convention here. */}
			{canManage && (
				<div className="flex flex-col gap-2 border-t p-2">
					<div className="flex items-center gap-2">
						<input
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === 'Enter') handleSend()
							}}
							placeholder={t('workspace.journal.composerPlaceholder')}
							className="flex-1 rounded-lg border bg-background px-2 py-1.5 text-sm"
						/>
						<button
							type="button"
							disabled={!composer.canSend}
							onClick={handleSend}
							className="flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-sm text-primary-foreground disabled:opacity-60"
						>
							<Send className="size-3.5" />
							{t('workspace.journal.send')}
						</button>
					</div>
					<div className="flex flex-wrap items-center gap-1.5">
						{MANUAL_VISIBILITY_OPTIONS.map((option) => {
							const OptionIcon = VISIBILITY_ICON[option]
							return (
								<button
									key={option}
									type="button"
									onClick={() => setVisibility(option)}
									className={cn(
										'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs',
										visibility === option
											? 'bg-primary text-primary-foreground'
											: 'border text-muted-foreground hover:bg-muted',
									)}
								>
									<OptionIcon className="size-3" />
									{t(`workspace.journal.visibility.${option}`)}
								</button>
							)
						})}
					</div>
					{/* Optional severity for the manual entry, beside visibility. */}
					<div className="flex flex-wrap items-center gap-1.5">
						<span className="mr-0.5 flex items-center gap-1 text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground">
							{t('workspace.journal.levelLabel')}
						</span>
						<button
							type="button"
							onClick={() => setComposerLevel(null)}
							className={cn(
								'rounded-full px-2 py-0.5 text-xs',
								composerLevel === null
									? 'bg-primary text-primary-foreground'
									: 'border text-muted-foreground hover:bg-muted',
							)}
						>
							{t('workspace.journal.levelNone')}
						</button>
						{LEVELS.map((lvl) => (
							<button
								key={lvl}
								type="button"
								onClick={() => setComposerLevel(lvl)}
								title={t(`workspace.journal.level.${lvl}`)}
								aria-label={t(`workspace.journal.level.${lvl}`)}
								aria-pressed={composerLevel === lvl}
								className={cn(
									'flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
									composerLevel === lvl
										? LEVEL_BADGE[lvl]
										: 'border text-muted-foreground hover:bg-muted',
								)}
							>
								<span className={cn('size-1.5 rounded-full', LEVEL_DOT[lvl])} />
								{lvl}
							</button>
						))}
					</div>
				</div>
			)}
		</div>
	)
}
