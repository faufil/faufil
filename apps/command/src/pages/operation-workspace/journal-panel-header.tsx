import { useTranslation } from 'react-i18next'

import { JournalExportMenu } from './journal-export-menu'
import { JournalFilterMenu } from './journal-filter-menu'
import type { useJournalFeed } from './use-journal-feed'

type JournalFeedFilter = ReturnType<typeof useJournalFeed>['filter']

// The Journal's title row: Filtrer, Exporter and the realtime indicator. At 1280 px the
// panel is 340 px wide and the row must stay on one line in French, even with the filter count
// badge shown: the indicator never wraps or shrinks, and the two buttons are a little tighter than
// the default small button to make room for it.
export function JournalPanelHeader({
	operationId,
	canManage,
	filter,
	locale,
}: {
	operationId: string
	canManage: boolean
	filter: JournalFeedFilter
	locale: string
}) {
	const { t } = useTranslation()
	return (
		<div className="flex items-center gap-1.5 border-b px-3 py-2">
			<h3 className="text-sm font-semibold">{t('workspace.tabs.journal')}</h3>
			<JournalFilterMenu
				state={filter.state}
				onChange={filter.setState}
				activeAxes={filter.activeAxes}
				onReset={filter.reset}
				resettable={filter.isActive}
			/>
			{/* Same Admin/Éditeur gate as the composer below, hidden
			   (not disabled) for anyone else. */}
			{canManage && (
				<JournalExportMenu
					operationId={operationId}
					filter={filter.effective}
					filterState={filter.state}
					query={filter.query}
					locale={locale}
				/>
			)}
			{/* Realtime indicator, always live while open. Only the dot pulses (contrast). */}
			<span className="ml-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
				<span className="tt-live-pulse size-1.5 rounded-full bg-[oklch(0.65_0.18_145)]" />
				{t('workspace.journal.live')}
			</span>
		</div>
	)
}
