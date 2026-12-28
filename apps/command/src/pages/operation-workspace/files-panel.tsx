import { Files } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { AssetRow } from './dialogs'
import { FilesDaySection } from './files-day-section'
import { FilesPanelHeader } from './files-panel-header'
import {
	type FilesSearch,
	type MessageFileRow,
	groupFilesByDay,
	viewerMessages,
} from './files-tab-helpers'
import { MessageFilesProvider } from './message-files-provider'
import type { ThreadTarget } from './messages-panel-helpers'
import { toThreadTarget } from './pending-thread'
import { useMessageFiles } from './use-message-files'

// Under a filter, the explanation of where files come from would read as a wrong answer.
export function EmptyFiles({ filtered }: { filtered: boolean }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
			<Files className="size-8 text-muted-foreground" aria-hidden />
			<p className="font-semibold">{t('workspace.files.empty.title')}</p>
			{filtered ? null : (
				<p className="text-sm text-muted-foreground">{t('workspace.files.empty.description')}</p>
			)}
		</div>
	)
}

// Loads the next page once the bottom of the list comes into view.
export function useLoadMoreWhenVisible(enabled: boolean, loadMore: () => void) {
	const sentinel = useRef<HTMLDivElement>(null)
	const latest = useRef(loadMore)
	latest.current = loadMore
	useEffect(() => {
		const element = sentinel.current
		if (!enabled || !element || typeof IntersectionObserver === 'undefined') return
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) latest.current()
			},
			{ rootMargin: '400px' },
		)
		observer.observe(element)
		return () => observer.disconnect()
	}, [enabled])
	return sentinel
}

// The Fichiers tab: every photo and PDF of the Messages the operator may read, by day,
// most recent first. The map stays on the right; the filters live in the address.
export function FilesPanel({
	operationId,
	assets,
	search,
	onSearchChange,
	canRemove,
	onOpenMessage,
}: {
	operationId: string
	assets: AssetRow[]
	search: FilesSearch
	onSearchChange: (patch: Partial<FilesSearch>) => void
	// Only an Admin of the Operation removes a file.
	canRemove: boolean
	onOpenMessage: (target: ThreadTarget, messageId: string) => void
}) {
	const { t } = useTranslation()
	const { query, files, totals, refresh } = useMessageFiles(operationId, search)
	const days = useMemo(() => groupFilesByDay(files), [files])
	const messages = useMemo(() => viewerMessages(files), [files])
	const sentinel = useLoadMoreWhenVisible(query.hasNextPage && !query.isFetchingNextPage, () => {
		void query.fetchNextPage()
	})

	function showMessage(file: MessageFileRow) {
		onOpenMessage(toThreadTarget(file), file.messageId)
	}

	return (
		<div className="flex h-full w-[min(52rem,58vw)] min-w-[28rem] shrink-0 flex-col border-r">
			<FilesPanelHeader search={search} totals={totals} assets={assets} onChange={onSearchChange} />
			<p className="sr-only" aria-live="polite">
				{totals ? t('workspace.files.count', { count: totals[search.files ?? 'all'].count }) : ''}
			</p>
			{query.isSuccess && files.length === 0 ? (
				<EmptyFiles filtered={Boolean(search.files || search.fileAsset || search.fileDay)} />
			) : (
				<MessageFilesProvider
					messages={messages}
					assets={assets}
					canRemove={canRemove}
					onRemoved={refresh}
				>
					<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5">
						{days.map((day) => (
							<FilesDaySection key={day.key} day={day} onShowMessage={showMessage} />
						))}
						<div ref={sentinel} aria-hidden />
					</div>
				</MessageFilesProvider>
			)}
		</div>
	)
}
