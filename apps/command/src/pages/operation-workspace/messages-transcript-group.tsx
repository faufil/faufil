import { useTranslation } from 'react-i18next'

import { FieldAuthorAvatar } from './field-author-avatar'
import { messageAuthorName } from './message-author-name'
import { MessageBubble } from './message-bubble'
import { MessageMeta, formatMessageMeta } from './message-meta'
import { type QuoteContext, buildQuotePreview, messageMapPoint } from './message-reply'
import type { TranscriptSourceItem } from './messages-optimistic-sends'
import { isOwnMessage } from './messages-read-helpers'
import type { MessageRow } from './messages-row-types'
import type { TranscriptMessageGroup } from './messages-transcript-helpers'
import { resolveGroupHeaderLabel } from './messages-transcript-helpers'
import { type SmsReceiptRow, messageViaSms } from './sms-receipts'

export interface TranscriptGroupContext extends QuoteContext {
	canShowReceipts: boolean
	smsReceipts?: SmsReceiptRow[]
	onRetryPendingSend: (localId: string) => void
	onCancelPendingSend?: (localId: string) => void
	onQuoteClick: (messageId: string) => void
	// The actions a received message offers on hover or keyboard focus.
	onReply?: (message: MessageRow) => void
	onShowOnMap?: (message: MessageRow) => void
}

// « Répondre » and « Voir sur la carte », offered on a received message only.
function receivedMessageActions(row: MessageRow, context: TranscriptGroupContext) {
	if (isOwnMessage(row.authorId, context.currentUserId)) return undefined
	const { onReply, onShowOnMap } = context
	return {
		onReply: onReply ? () => onReply(row) : null,
		onShowOnMap: onShowOnMap && messageMapPoint(row) ? () => onShowOnMap(row) : null,
	}
}

// One run of consecutive messages from the same author; each Coordination bubble
// has its own meta line. A field group opens on the author's photo and name, then the
// Moyen outside its own fil; an anonymized author shows the Moyen alone.
export function TranscriptGroup({
	group,
	context,
}: {
	group: TranscriptMessageGroup<TranscriptSourceItem<MessageRow>>
	context: TranscriptGroupContext
}) {
	const { t, i18n } = useTranslation()
	const first = group.messages[0]
	const firstRow = first?.kind === 'sent' ? first.row : null
	const header = resolveGroupHeaderLabel(
		{
			isPending: !firstRow,
			authorId: firstRow?.authorId ?? null,
			authorName: firstRow ? messageAuthorName(firstRow, t) : null,
			authorAssetId: firstRow?.authorAssetId ?? null,
			fromField: group.fromField,
		},
		context.currentUserId,
		context.assetNameById,
		t('workspace.messages.you'),
	)
	const isMine = !firstRow || isOwnMessage(firstRow.authorId, context.currentUserId)

	const bubbles = group.messages.map((entry, index) => {
		if (entry.kind === 'pending') {
			return (
				<MessageBubble
					key={entry.id}
					kind="pending"
					pending={entry.pending}
					onRetry={context.onRetryPendingSend}
					onCancel={context.onCancelPendingSend}
				/>
			)
		}
		const previous = group.messages[index - 1]
		const row = entry.row
		const showMeta =
			!group.fromField ||
			(previous?.kind === 'sent' &&
				formatMessageMeta(previous.row, t, i18n.language) !==
					formatMessageMeta(entry.row, t, i18n.language))
		return (
			<MessageBubble
				key={entry.id}
				kind="sent"
				message={entry.row}
				quote={buildQuotePreview(entry.row, context, t)}
				onQuoteClick={context.onQuoteClick}
				canShowReceipt={context.canShowReceipts}
				selectedTargetType={context.target.targetType}
				authorLabel={isMine || group.fromField ? null : header.name || null}
				showMeta={showMeta}
				smsVia={messageViaSms(context.smsReceipts ?? [], row.id)}
				actions={receivedMessageActions(row, context)}
			/>
		)
	})
	if (!group.fromField) return <div className="flex flex-col items-end gap-1">{bubbles}</div>
	const showAsset = header.name && header.assetName && context.target.targetType !== 'asset'
	return (
		<div className="flex items-start gap-2">
			<FieldAuthorAvatar name={header.name} row={firstRow} />
			<div className="flex min-w-0 flex-1 flex-col items-start gap-1">
				<span className="text-xs text-muted-foreground">
					<span className="font-semibold text-foreground">{header.name || header.assetName}</span>
					{showAsset ? ` · ${header.assetName}` : null}
					{firstRow ? <MessageMeta message={firstRow} prefix=" · " /> : null}
				</span>
				{bubbles}
			</div>
		</div>
	)
}
