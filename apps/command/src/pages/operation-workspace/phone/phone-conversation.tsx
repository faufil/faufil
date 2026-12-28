import { ChevronLeft, MapPin, Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import type { AssetRow, TeamRow } from '../dialogs'
import { MessageFilesProvider } from '../message-files-provider'
import { MessagesComposer } from '../messages-composer'
import { resolveContextLine } from '../messages-conversation-header'
import type { MessageIdentity, ThreadTarget } from '../messages-panel-helpers'
import { MessagesTranscript } from '../messages-transcript'
import type { MessagesPanelModel } from '../use-messages-panel'
import { PhoneMessageMenu } from './phone-message-menu'
import { useKeepLatestInView, useKeyboardSafeBox } from './use-keyboard-safe-box'
import { useLongPressMessage } from './use-long-press-message'

// The desktop's bubbles and field, adapted from outside: 16 px text so that touching the field
// does not zoom the page, no hover gestures (the long press replaces them), no system callout.
const PHONE_CONVERSATION_CLASS =
	'fixed inset-x-0 top-0 z-30 flex h-dvh flex-col bg-background [&_textarea]:text-base [&_[data-bubble-actions]]:hidden [&_[data-message-id]]:select-none [&_[data-message-id]]:[-webkit-touch-callout:none]'

// A conversation on a phone (maquette 09-conversation): the whole screen, the
// bottom bar hidden, the field kept above the keyboard. Entrée goes to the line; only the
// button sends, as a phone keyboard has no Maj+Entrée.
export function PhoneConversation({
	target,
	model: m,
	teams,
	assets,
	currentUserId,
	myMessageIdentity,
	onBack,
}: {
	target: ThreadTarget
	model: MessagesPanelModel
	teams: Array<TeamRow>
	assets: Array<AssetRow>
	currentUserId: string | null | undefined
	myMessageIdentity: MessageIdentity | null
	onBack: () => void
}) {
	const { t } = useTranslation()
	const boxRef = useRef<HTMLDivElement>(null)
	const boxStyle = useKeyboardSafeBox()
	useKeepLatestInView(boxRef)
	const [menuMessageId, setMenuMessageId] = useState<string | null>(null)
	const longPress = useLongPressMessage(setMenuMessageId)
	const [searchOpen, setSearchOpen] = useState(false)
	const { composer } = m.sending
	const { threadDraft } = composer
	const contextLine = resolveContextLine(target, teams, assets, m.positionByAssetId, t)
	const menuMessage = m.messages?.find((message) => message.id === menuMessageId)
	const searching = m.inThreadQuery.trim() !== ''

	return (
		<section
			ref={boxRef}
			aria-label={m.selectedLabel}
			style={boxStyle}
			className={PHONE_CONVERSATION_CLASS}
			{...longPress}
		>
			<header className="flex shrink-0 items-center gap-1 border-b px-1 py-1.5">
				<Button
					variant="ghost"
					size="icon"
					aria-label={t('workspace.phone.messages.back')}
					onClick={onBack}
					className="size-11 shrink-0"
				>
					<ChevronLeft className="size-6" />
				</Button>
				<div className="flex min-w-0 flex-1 flex-col">
					<h2 className="truncate text-base font-semibold">{m.selectedLabel}</h2>
					{contextLine && (
						<span className="truncate text-sm text-muted-foreground">{contextLine}</span>
					)}
				</div>
				<Button
					variant="ghost"
					size="icon"
					aria-label={t('workspace.messages.actions.searchInThread')}
					aria-pressed={searchOpen || searching}
					onClick={() => setSearchOpen((open) => !open)}
					className={cn('size-11 shrink-0', searching && 'text-primary')}
				>
					<Search className="size-5" />
				</Button>
				{m.onCenterOnMap && (
					<Button variant="outline" onClick={m.onCenterOnMap} className="h-11 shrink-0 gap-1.5">
						<MapPin className="size-5" aria-hidden />
						{t('workspace.phone.messages.map')}
					</Button>
				)}
			</header>
			{searchOpen && (
				<div className="shrink-0 border-b px-3 py-2">
					<Input
						autoFocus
						type="search"
						value={m.inThreadQuery}
						onChange={(event) => m.setInThreadQuery(event.target.value)}
						placeholder={t('workspace.messages.actions.searchInThreadPlaceholder')}
						aria-label={t('workspace.messages.actions.searchInThread')}
						className="h-11 text-base"
					/>
				</div>
			)}
			<MessageFilesProvider
				messages={m.messages}
				assets={assets}
				canRemove={myMessageIdentity?.role === 'ADMIN'}
				onRemoved={m.invalidateAfterMessage}
				onReply={m.onReply}
				onShowOnMap={m.onShowOnMap}
			>
				<MessagesTranscript
					target={target}
					messages={m.inThreadFiltered}
					unreadCount={m.selectedUnreadCount}
					pendingSends={m.pendingForSelected}
					currentUserId={currentUserId}
					messageById={m.messageById}
					threads={m.threads}
					assets={assets}
					canShowReceipts={m.canShowReceipts}
					smsReceipts={m.smsReceipts}
					onRetryPendingSend={m.sending.retryPendingSend}
					onCancelPendingSend={m.sending.cancelPendingSend}
					onReply={m.onReply}
					onShowOnMap={m.onShowOnMap}
				/>
			</MessageFilesProvider>
			<div className="shrink-0 border-t pb-[env(safe-area-inset-bottom)]">
				<MessagesComposer
					composerRef={m.composerRef}
					threadLabel={m.selectedLabel}
					draft={threadDraft.text}
					onDraftChange={threadDraft.setText}
					urgent={threadDraft.urgent}
					onUrgentChange={threadDraft.setUrgent}
					isBroadcastThread={target.targetType === 'operation'}
					replyTo={threadDraft.replyTo}
					onCancelReply={composer.cancelReply}
					onKeyDown={() => {}}
					onSend={composer.send}
					isSending={m.isSending}
					lockedReason={m.lockedReason}
					attachments={{ ...threadDraft, isDropTarget: false }}
				/>
			</div>
			{menuMessage ? (
				<PhoneMessageMenu
					message={menuMessage}
					canShowReceipts={m.canShowReceipts}
					onReply={m.onReply}
					onShowOnMap={m.onShowOnMap}
					onClose={() => setMenuMessageId(null)}
				/>
			) : null}
		</section>
	)
}
