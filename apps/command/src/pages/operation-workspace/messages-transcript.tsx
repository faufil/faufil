import { ArrowDown, ChevronDown, MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { AssetRow } from './dialogs'
import type { PendingSend } from './messages-optimistic-sends'
import { buildTranscriptSource } from './messages-optimistic-sends'
import { isOwnMessage, threadTargetKey } from './messages-read-helpers'
import type { MessageRow } from './messages-row-types'
import { TranscriptGroup, type TranscriptGroupContext } from './messages-transcript-group'
import { groupMessagesForTranscript } from './messages-transcript-helpers'
import { useNewMessagesBoundary } from './use-new-messages-boundary'
import { scrollToMessage, useTranscriptScroll } from './use-transcript-scroll'

function formatDayDividerLabel(date: Date, todayLabel: string, language: string): string {
	const now = new Date()
	const sameDay =
		date.getFullYear() === now.getFullYear() &&
		date.getMonth() === now.getMonth() &&
		date.getDate() === now.getDate()
	if (sameDay) return todayLabel
	return new Intl.DateTimeFormat(language, {
		day: 'numeric',
		month: 'long',
		year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
	}).format(date)
}

type SharedWithGroups =
	| 'target'
	| 'currentUserId'
	| 'messageById'
	| 'threads'
	| 'canShowReceipts'
	| 'smsReceipts'
type GroupHandlers = 'onRetryPendingSend' | 'onCancelPendingSend' | 'onReply' | 'onShowOnMap'

interface MessagesTranscriptProps
	extends Pick<TranscriptGroupContext, SharedWithGroups | GroupHandlers> {
	messages: Array<MessageRow> | undefined
	// The open thread's unread count (`null` until known): the count it had when
	// it opened places the "Nouveaux messages" separator.
	unreadCount: number | null
	pendingSends: Array<PendingSend>
	assets: Array<AssetRow>
}

// The conversation: day separators, groups by author, the
// "Nouveaux messages" separator and the "N nouveaux" button. Data lives in
// messages-panel.tsx; each group renders in messages-transcript-group.tsx.
export function MessagesTranscript({
	messages,
	unreadCount,
	pendingSends,
	assets,
	...shared
}: MessagesTranscriptProps) {
	const { t, i18n } = useTranslation()
	const { target, currentUserId } = shared
	const targetKey = threadTargetKey(target)
	const firstUnreadId = useNewMessagesBoundary(
		targetKey,
		messages ?? [],
		unreadCount,
		currentUserId,
	)

	const source = buildTranscriptSource(messages ?? [], pendingSends, currentUserId)
	const items = groupMessagesForTranscript(
		source,
		(date) =>
			formatDayDividerLabel(date, t('workspace.messages.daySeparator.today'), i18n.language),
		firstUnreadId,
	)
	const scroll = useTranscriptScroll(
		targetKey,
		source.map((entry) => ({
			id: entry.id,
			isIncoming: entry.kind === 'sent' && !isOwnMessage(entry.authorId, currentUserId),
		})),
	)

	const context: TranscriptGroupContext = {
		...shared,
		assetNameById: new Map(assets.map((asset) => [asset.id, asset.name])),
		onQuoteClick: (messageId) => scrollToMessage(scroll.scrollRef.current, messageId),
	}

	// `items` holds any in-flight send: a fil with only that one isn't shown as empty.
	if (items.length === 0) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
				<MessageSquare className="size-6 text-muted-foreground" />
				<p className="text-sm text-muted-foreground">{t('workspace.messages.empty')}</p>
			</div>
		)
	}

	return (
		<div className="relative flex min-h-0 flex-1 flex-col">
			<div
				ref={scroll.scrollRef}
				onScroll={scroll.handleScroll}
				role="log"
				aria-label={t('workspace.messages.conversationLabel')}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable log must be reachable by keyboard to scroll it
				tabIndex={0}
				className="flex flex-1 flex-col gap-3 overflow-y-auto p-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
			>
				{items.map((item) => {
					if (item.kind === 'day') {
						return (
							<p key={item.key} className="py-1 text-center text-xs text-muted-foreground">
								{item.label}
							</p>
						)
					}
					if (item.kind === 'new') {
						return (
							<p key={item.key} className="flex justify-center">
								<span className="rounded-full bg-primary-100 px-3 py-0.5 text-xs font-semibold text-primary-800 dark:bg-primary-800 dark:text-primary-100">
									{t('workspace.messages.newMessagesSeparator')}
								</span>
							</p>
						)
					}
					return (
						<TranscriptGroup
							key={`${item.authorKey}-${item.messages[0]?.id}`}
							group={item}
							context={context}
						/>
					)
				})}
			</div>
			{scroll.isNearBottom ? null : (
				<div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
					{scroll.newCount > 0 ? (
						<Button
							size="sm"
							onClick={scroll.scrollToFirstNew}
							className="pointer-events-auto rounded-full shadow"
						>
							<ChevronDown className="size-3.5" />
							{t('workspace.messages.newMessagesButton', { count: scroll.newCount })}
						</Button>
					) : (
						<Button
							size="sm"
							variant="secondary"
							onClick={scroll.scrollToLatest}
							className="pointer-events-auto shadow"
						>
							<ArrowDown className="size-3.5" />
							{t('workspace.messages.scrollToLatest')}
						</Button>
					)}
				</div>
			)}
		</div>
	)
}
