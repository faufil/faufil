import { BellRing } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import type { MentionCandidate, MessageMention } from '@faufil/domain'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { QuotePreview } from './message-reply'
import * as Files from './messages-composer-files'
import { ComposerField } from './messages-composer-mentions'
import { ComposerReadOnly, ComposerReplyQuote } from './messages-composer-parts'
import { type AttachProps, AttachSlots, AttachedRows, hasContent } from './messages-composer-place'
import { ComposerSendButton } from './messages-composer-send'
import { ComposerConsumptionLink } from './messages-consumption-link'
import type { MessageLockedReason } from './messages-panel-helpers'
import { ComposerNoUser } from './no-user'

// The field grows up to this height (~6 lines), then scrolls: the thread stays in view.
export const COMPOSER_MAX_HEIGHT_PX = 144

interface MessagesComposerProps extends AttachProps {
	composerRef: RefObject<HTMLTextAreaElement | null>
	threadLabel: string
	draft: string
	onDraftChange: (value: string, mentions: MessageMention[]) => void
	// `@` mentions a Moyen: where the names are in `draft`, and the Moyens offered.
	mentions?: MessageMention[]
	mentionCandidates?: readonly MentionCandidate[]
	urgent: boolean
	onUrgentChange: (value: boolean) => void
	isBroadcastThread?: boolean // The Opération-wide fil's send button says « À tous »
	targetAssetId?: string | null // A Moyen's fil: a notice above the field when nobody is assigned
	sendText?: string // A labelled send button (« Envoyer à 3 moyens »)
	// The message being answered, and how to drop it (the cross, or Échap).
	replyTo?: QuotePreview | null
	onCancelReply?: () => void
	onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
	onSend: () => void
	isSending: boolean
	lockedReason: MessageLockedReason | null
}

// One line: paperclip, place, growing field, « Urgent », send. The fil's name is the
// placeholder; under the card only « Voir la consommation » after a space refusal.
export function MessagesComposer(props: MessagesComposerProps) {
	const { draft, urgent, replyTo, onCancelReply, isSending, lockedReason, attachments } = props
	const { t } = useTranslation()
	if (lockedReason) return <ComposerReadOnly reason={lockedReason} />
	if (attachments?.isDropTarget) return <Files.ComposerDropZone />

	const sendable = hasContent(draft, props)
	function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key === 'Escape' && replyTo && onCancelReply) {
			event.preventDefault()
			onCancelReply()
			return
		}
		props.onKeyDown(event)
	}

	return (
		<div className="p-2">
			<div className="relative rounded-xl border bg-card focus-within:border-primary">
				<ComposerNoUser assetId={props.targetAssetId} />
				{replyTo && onCancelReply ? (
					<ComposerReplyQuote quote={replyTo} onCancel={onCancelReply} />
				) : null}
				<AttachedRows attachments={attachments} place={props.place} />
				<div className="flex items-end gap-1 p-1">
					<AttachSlots {...props} />
					<ComposerField
						composerRef={props.composerRef}
						text={draft}
						mentions={props.mentions ?? []}
						candidates={props.mentionCandidates}
						onChange={props.onDraftChange}
						onKeyDown={handleKeyDown}
						onPaste={(event) => Files.pasteFiles(event, attachments)}
						placeholder={t('workspace.messages.composerPlaceholder', { name: props.threadLabel })}
						maxHeight={COMPOSER_MAX_HEIGHT_PX}
					/>
					<Button
						type="button"
						size="sm"
						variant="ghost"
						aria-pressed={urgent}
						onClick={() => props.onUrgentChange(!urgent)}
						className={cn(
							'h-8 shrink-0 gap-1 px-2 text-sm text-muted-foreground',
							urgent &&
								'bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/60 dark:text-amber-100',
						)}
					>
						<BellRing className="size-4" aria-hidden />
						{t('workspace.messages.urgent')}
					</Button>
					<ComposerSendButton
						hasText={sendable}
						toAll={!!props.isBroadcastThread && sendable}
						sendText={props.sendText}
						isSending={isSending}
						onSend={props.onSend}
					/>
				</div>
			</div>
			<ComposerConsumptionLink refused={attachments?.refused} />
		</div>
	)
}
