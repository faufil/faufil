import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import type { MessageDraftMap } from '../message-drafts'
import type { ThreadTarget } from '../messages-panel-helpers'
import { filterThreadsByUnread } from '../messages-read-helpers'
import type { AssetPositionRow, ThreadRow } from '../messages-row-types'
import {
	type ThreadNature,
	filterThreadsByQuery,
	groupThreadsByNature,
} from '../messages-thread-helpers'
import { ThreadAvatar } from '../thread-avatar'
import { ThreadPreview } from '../thread-preview'
import { useThreadRowModel } from '../thread-row-model'

interface PhoneThreadListProps {
	threads: Array<ThreadRow>
	onOpen: (target: ThreadTarget) => void
	drafts: MessageDraftMap
	query: string
	onQueryChange: (query: string) => void
	currentUserId: string | null | undefined
	positionByAssetId: Map<string, AssetPositionRow>
	// A conversation is open over the list: out of reach until it closes.
	inert?: boolean
}

// The fils on the whole screen (maquette 08-messages). The search and
// « Non lus » open from the magnifier right of the title, as the list needs the room.
export function PhoneThreadList(props: PhoneThreadListProps) {
	const { threads, query, onQueryChange } = props
	const { t } = useTranslation()
	const [searchOpen, setSearchOpen] = useState(false)
	const [unreadOnly, setUnreadOnly] = useState(false)
	const filtered = filterThreadsByUnread(filterThreadsByQuery(threads, query), unreadOnly, null)
	const groups = groupThreadsByNature(filtered)
	const filtering = unreadOnly || query.trim() !== ''

	return (
		<div inert={props.inert} className="flex h-full min-h-0 flex-col">
			<div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
				<h2 className="text-xl font-semibold">{t('workspace.tabs.messages')}</h2>
				<Button
					variant="ghost"
					size="icon"
					aria-label={t('workspace.phone.messages.search')}
					aria-expanded={searchOpen}
					onClick={() => setSearchOpen((open) => !open)}
					className={cn('size-11', filtering && 'text-primary')}
				>
					<Search className="size-5" />
				</Button>
			</div>
			{searchOpen && (
				<div className="flex items-center gap-2 px-4 pb-2">
					<Input
						autoFocus
						type="search"
						value={query}
						onChange={(event) => onQueryChange(event.target.value)}
						placeholder={t('workspace.messages.searchThreadsPlaceholder')}
						aria-label={t('workspace.phone.messages.search')}
						className="h-11 flex-1 text-base"
					/>
					<Button
						variant="outline"
						aria-pressed={unreadOnly}
						onClick={() => setUnreadOnly(!unreadOnly)}
						className={cn('h-11 shrink-0 rounded-full', unreadOnly && 'bg-accent')}
					>
						{t('workspace.messages.unreadFilter')}
					</Button>
				</div>
			)}
			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				{groups.map(({ nature, threads: natureThreads }) => (
					<section key={nature} aria-label={t(`workspace.messages.groups.${nature}`)}>
						<h3 className="px-4 pt-4 pb-1 text-sm text-muted-foreground">
							{t(`workspace.messages.groups.${nature}`)}
						</h3>
						{natureThreads.map((thread) => (
							<PhoneThreadRow
								key={`${thread.targetType}:${thread.targetOrganizationId}:${thread.targetTeamId}:${thread.targetAssetId}`}
								thread={thread}
								nature={nature}
								{...props}
							/>
						))}
					</section>
				))}
				{threads.length === 0 && (
					<p className="p-4 text-sm text-muted-foreground">
						{t('workspace.messages.emptyThreads')}
					</p>
				)}
			</div>
		</div>
	)
}

function PhoneThreadRow({
	thread,
	nature,
	onOpen,
	drafts,
	currentUserId,
	positionByAssetId,
}: PhoneThreadListProps & { thread: ThreadRow; nature: ThreadNature }) {
	const { t } = useTranslation()
	const position = thread.targetAssetId ? positionByAssetId.get(thread.targetAssetId) : undefined
	const row = useThreadRowModel(thread, null, drafts, currentUserId, position)
	return (
		<button
			type="button"
			onClick={() => onOpen(row.target)}
			className="flex min-h-16 w-full items-center gap-3 border-b px-4 py-3 text-left active:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
		>
			<span className="[&>span>span:first-child]:size-10 [&_svg]:size-5">
				<ThreadAvatar
					nature={nature}
					assetId={thread.targetAssetId}
					presenceTier={row.tier}
					lastCapturedAt={position?.lastCapturedAt}
				/>
			</span>
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="flex items-baseline justify-between gap-2">
					<span className={cn('truncate text-base', row.unread && 'font-semibold')}>
						{row.label}
					</span>
					{row.date && <span className="shrink-0 text-sm text-muted-foreground">{row.date}</span>}
				</span>
				<ThreadPreview
					text={row.preview || t('workspace.phone.messages.noMessage')}
					isLocation={row.previewIsLocation}
					unread={row.unread}
					className={cn('text-sm', row.unread && 'font-medium')}
				/>
			</span>
			{row.unread && (
				<Badge className="h-6 min-w-6 shrink-0 justify-center rounded-full px-1.5">
					{thread.unreadCount}
				</Badge>
			)}
		</button>
	)
}
