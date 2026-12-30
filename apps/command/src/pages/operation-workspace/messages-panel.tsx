import { MessageFilesProvider } from './message-files-provider'
import { MessagesColumns } from './messages-columns'
import { MessagesComposer } from './messages-composer'
import { useMentionCandidates } from './messages-composer-mentions'
import { MessagesConversationHeader } from './messages-conversation-header'
import { withRevealMap } from './messages-map-fold'
import { MessagesProviders } from './messages-providers'
import { MessagesThreadList } from './messages-thread-list'
import { MessagesTranscript } from './messages-transcript'
import { useComposerPlace } from './use-composer-place'
import { type MessagesPanelProps, useMessagesPanel } from './use-messages-panel'
import { useResizableConversationWidth } from './use-resizable-conversation-width'
import { useSelectedThread } from './visible-message-thread'

export type { MessagesPanelProps } from './use-messages-panel'

// App PC Messages panel. Its data, shared with the phone, is in use-messages-panel.ts.
export function MessagesPanel(props: MessagesPanelProps & { onRevealMap?: () => void }) {
	const { operationId, teams, assets, myMessageIdentity, currentUserId, drafts } = props
	const resize = useResizableConversationWidth()
	const [selected, setSelected] = useSelectedThread()
	const reveal = resize.layout.mapFolded ? props.onRevealMap : undefined
	const open = { selected, setSelected, openFirstOnArrival: true }
	const m = useMessagesPanel(withRevealMap(props, reveal), open)
	const { composer, drop } = m.sending
	const threadDraft = composer.threadDraft
	const place = useComposerPlace({ ...props, ...m, target: selected, leaveForMap: reveal })
	const mentionCandidates = useMentionCandidates(assets, teams)
	return (
		<MessagesProviders operationId={operationId} assets={assets} locations={m.locationActions}>
			<MessagesColumns
				resize={resize}
				dropHandlers={drop.handlers}
				threadList={
					<MessagesThreadList
						threads={m.threads}
						selected={selected}
						onSelect={setSelected}
						drafts={drafts.drafts}
						query={m.threadQuery}
						onQueryChange={m.setThreadQuery}
						currentUserId={currentUserId}
						positionByAssetId={m.positionByAssetId}
					/>
				}
			>
				{selected ? (
					<>
						<MessagesConversationHeader
							target={selected}
							label={m.selectedLabel}
							teams={teams}
							assets={assets}
							positionByAssetId={m.positionByAssetId}
							onCenterOnMap={m.onCenterOnMap}
							searchQuery={m.inThreadQuery}
							onSearchQueryChange={m.setInThreadQuery}
							isSearchCapped={(m.messages?.length ?? 0) >= 200}
						/>
						<MessageFilesProvider
							messages={m.messages}
							assets={assets}
							canRemove={myMessageIdentity?.role === 'ADMIN'}
							onRemoved={m.invalidateAfterMessage}
							onReply={m.onReply}
							onShowOnMap={m.onShowOnMap}
						>
							<MessagesTranscript
								target={selected}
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
						<MessagesComposer
							composerRef={m.composerRef}
							threadLabel={m.selectedLabel}
							draft={threadDraft.text}
							onDraftChange={threadDraft.setText}
							mentions={threadDraft.mentions}
							mentionCandidates={mentionCandidates}
							urgent={threadDraft.urgent}
							onUrgentChange={threadDraft.setUrgent}
							isBroadcastThread={selected.targetType === 'operation'}
							targetAssetId={selected.targetAssetId}
							replyTo={threadDraft.replyTo}
							onCancelReply={composer.cancelReply}
							onKeyDown={composer.handleKeyDown}
							onSend={composer.send}
							isSending={m.isSending}
							lockedReason={m.lockedReason}
							attachments={{ ...threadDraft, isDropTarget: drop.isOver }}
							place={place}
						/>
					</>
				) : (
					<div className="flex flex-1 items-center justify-center" />
				)}
			</MessagesColumns>
		</MessagesProviders>
	)
}
