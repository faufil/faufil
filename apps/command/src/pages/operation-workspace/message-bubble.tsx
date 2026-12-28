import { MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { type MessageActions, MessageBubbleActions } from './message-bubble-actions'
import { MessageAttachments, PendingAttachments } from './message-bubble-attachments'
import { BubbleQuote, UrgentTag } from './message-bubble-parts'
import { PendingMeta, type PendingMetaProps } from './message-bubble-pending'
import type { QuotePreview } from './message-reply'
import { SentMeta } from './message-sent-meta'
import { MessageBody } from './message-text'
import { type ThreadTarget, isFromField } from './messages-panel-helpers'
import type { MessageRow } from './messages-row-types'
import type { SmsVia } from './sms-receipts'

interface SentMessageBubbleProps {
	kind: 'sent'
	message: MessageRow
	// `undefined` when the message quotes nothing, `null` when its quote can't be resolved.
	quote: QuotePreview | null | undefined
	onQuoteClick: (messageId: string) => void
	canShowReceipt: boolean
	selectedTargetType: ThreadTarget['targetType']
	// Another operator's name on a Coordination message; `null` for the caller's own.
	authorLabel: string | null
	// A field bubble's meta line is dropped when the group header already says it.
	showMeta: boolean
	// Only on a received message.
	actions?: MessageActions
	// The message came by SMS: shown even when the group header holds the meta line.
	smsVia?: SmsVia | null
}

type PendingMessageBubbleProps = { kind: 'pending' } & PendingMetaProps

export type MessageBubbleProps = SentMessageBubbleProps | PendingMessageBubbleProps

function describeBubble(props: MessageBubbleProps) {
	if (props.kind === 'pending') {
		// A failed send drops its urgent tag, so amber and the red "Non envoyé" never meet.
		return {
			id: props.pending.localId,
			fromField: false,
			urgent: props.pending.status !== 'failed' && props.pending.urgent,
			text: props.pending.text,
			showMeta: true,
			// A send in flight or failed keeps the quote it was written with.
			quote: props.pending.quote ?? undefined,
			onQuoteClick: undefined,
			actions: undefined,
		}
	}
	return {
		id: props.message.id,
		fromField: isFromField(props.message),
		urgent: props.message.urgent,
		text: props.message.text,
		showMeta: props.showMeta,
		quote: props.quote,
		onQuoteClick: props.onQuoteClick,
		actions: props.actions,
	}
}

// Field messages on the left in grey, Coordination ones on the right in light
// green. A pending send is always the caller's own, so on the Coordination side.
export function MessageBubble(props: MessageBubbleProps) {
	const bubble = describeBubble(props)
	return (
		<div
			data-message-id={bubble.id}
			className={cn('flex w-full flex-col gap-0.5', bubble.fromField ? 'items-start' : 'items-end')}
		>
			<div className="group flex max-w-[85%] items-center gap-1">
				<div
					className={cn(
						'flex min-w-0 flex-col gap-1 rounded-xl px-2.5 py-1.5 text-sm text-foreground',
						bubble.fromField ? 'bg-muted' : 'bg-primary-100 dark:bg-primary-800',
					)}
				>
					{bubble.urgent ? <UrgentTag /> : null}
					{bubble.quote !== undefined ? (
						<BubbleQuote quote={bubble.quote} onClick={bubble.onQuoteClick} />
					) : null}
					{props.kind === 'pending' ? (
						<PendingAttachments pending={props.pending} />
					) : (
						<MessageAttachments messageId={bubble.id} attachments={props.message.attachments} />
					)}
					<MessageBody text={bubble.text} message={props.kind === 'sent' ? props.message : null} />
				</div>
				{bubble.actions?.onReply || bubble.actions?.onShowOnMap ? (
					<MessageBubbleActions actions={bubble.actions} />
				) : null}
			</div>
			{bubble.showMeta ? (
				<span className="flex items-center gap-1 px-1 text-xs text-muted-foreground">
					{props.kind === 'pending' ? (
						<PendingMeta pending={props.pending} onRetry={props.onRetry} />
					) : (
						<SentMeta {...props} />
					)}
				</span>
			) : null}
			{props.kind === 'sent' && props.smsVia ? <SmsViaLine sms={props.smsVia} /> : null}
		</div>
	)
}

function SmsViaLine({ sms }: { sms: SmsVia }) {
	const { t } = useTranslation()
	return (
		<span className="flex items-center gap-1 px-1 text-xs text-muted-foreground">
			<MessageSquare className="size-3.5 shrink-0" aria-hidden />
			{sms.viaName
				? t('smsLink.messageVia', { name: sms.viaName })
				: t('workspace.equipes.byCoordinates.sources.sms')}
		</span>
	)
}
