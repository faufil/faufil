import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'

import type { MessageDraftMap } from './message-drafts'
import type { ThreadTarget } from './messages-panel-helpers'
import { filterThreadsByUnread } from './messages-read-helpers'
import type { AssetPositionRow, ThreadRow } from './messages-row-types'
import { filterThreadsByQuery, groupThreadsByNature } from './messages-thread-helpers'
import { MessagesThreadListHeader } from './messages-thread-list-header'
import { ThreadButton } from './thread-button'

// Re-exported: messages-conversation-header.tsx and the tests import the avatar from here.
export { ThreadAvatar } from './thread-avatar'

const NO_DRAFTS: MessageDraftMap = {}

interface MessagesThreadListProps {
	threads: Array<ThreadRow>
	selected: ThreadTarget | null
	onSelect: (target: ThreadTarget) => void
	// A fil other than the open one that holds a draft shows it as its preview.
	drafts?: MessageDraftMap
	query: string
	onQueryChange: (query: string) => void
	currentUserId: string | null | undefined
	positionByAssetId: Map<string, AssetPositionRow>
}

export function MessagesThreadList({
	threads,
	selected,
	onSelect,
	drafts = NO_DRAFTS,
	query,
	onQueryChange,
	currentUserId,
	positionByAssetId,
}: MessagesThreadListProps) {
	const { t } = useTranslation()
	// "Non lus" stacks with the search; the open thread stays listed once read.
	const [unreadOnly, setUnreadOnly] = useState(false)
	const filtered = filterThreadsByUnread(filterThreadsByQuery(threads, query), unreadOnly, selected)
	const groups = groupThreadsByNature(filtered)

	return (
		<div className="flex h-full flex-col">
			<MessagesThreadListHeader unreadOnly={unreadOnly} onUnreadOnlyChange={setUnreadOnly} />
			<div className="border-b p-2">
				<div className="relative">
					<Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(event) => onQueryChange(event.target.value)}
						placeholder={t('workspace.messages.searchThreadsPlaceholder')}
						className="h-7 pl-7 text-xs"
					/>
				</div>
			</div>
			<div className="flex-1 overflow-y-auto p-1.5">
				{groups.map(({ nature, threads: natureThreads }) => (
					<div key={nature} className="mb-2">
						<div className="font-heading px-2 pt-1 pb-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
							{t(`workspace.messages.groups.${nature}`)}
						</div>
						{natureThreads.map((thread) => (
							<ThreadButton
								key={`${thread.targetType}:${thread.targetOrganizationId}:${thread.targetTeamId}:${thread.targetAssetId}`}
								thread={thread}
								nature={nature}
								selected={selected}
								onSelect={onSelect}
								drafts={drafts}
								currentUserId={currentUserId}
								position={
									thread.targetAssetId ? positionByAssetId.get(thread.targetAssetId) : undefined
								}
							/>
						))}
					</div>
				))}
				{threads.length === 0 && (
					<p className="p-2 text-xs text-muted-foreground">
						{t('workspace.messages.emptyThreads')}
					</p>
				)}
			</div>
		</div>
	)
}
