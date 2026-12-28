import { BellRing } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

import type { QuotePreview } from './message-reply'
import * as Files from './messages-composer-files'
import { ComposerReadOnly, ComposerReplyQuote } from './messages-composer-parts'
import { ComposerSendButton } from './messages-composer-send'
import { ComposerConsumptionLink } from './messages-consumption-link'
import type { MessageLockedReason } from './messages-panel-helpers'

// The field grows up to this height (~6 lines), then scrolls: the thread stays in view.
export const COMPOSER_MAX_HEIGHT_PX = 144

interface MessagesComposerProps {
	composerRef: RefObject<HTMLTextAreaElement | null>
	threadLabel: string
	draft: string
	onDraftChange: (value: string) => void
	urgent: boolean
	onUrgentChange: (value: boolean) => void
	isBroadcastThread?: boolean // The Opération-wide fil's send button says « À tous »
	sendText?: string // A labelled send button (« Envoyer à 3 moyens »)
	// The message being answered, and how to drop it (the cross, or Échap).
	replyTo?: QuotePreview | null
	onCancelReply?: () => void
	onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
	onSend: () => void
	isSending: boolean
	lockedReason: MessageLockedReason | null
	attachments?: Files.ComposerAttachments // The fil's files and refusal lines.
}

// One line: paperclip, growing field, « Urgent », send. The fil's name is the
// placeholder; under the card only « Voir la consommation » after a space refusal.
export function MessagesComposer(props: MessagesComposerProps) {
	const { draft, urgent, replyTo, onCancelReply, isSending, lockedReason, attachments } = props
	const { t } = useTranslation()
	if (lockedReason) return <ComposerReadOnly reason={lockedReason} />
	if (attachments?.isDropTarget) return <Files.ComposerDropZone />

	const hasText = draft.trim() !== '' || (attachments?.files.length ?? 0) > 0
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
			<div className="rounded-xl border bg-card focus-within:border-primary">
				{replyTo && onCancelReply ? (
					<ComposerReplyQuote quote={replyTo} onCancel={onCancelReply} />
				) : null}
				<Files.ComposerFileLists attachments={attachments} />
				<div className="flex items-end gap-1 p-1">
					<Files.ComposerAttachSlot attachments={attachments} />
					<Textarea
						ref={props.composerRef}
						value={draft}
						onChange={(event) => props.onDraftChange(event.target.value)}
						onKeyDown={handleKeyDown}
						onPaste={(event) => Files.pasteFiles(event, attachments)}
						placeholder={t('workspace.messages.composerPlaceholder', { name: props.threadLabel })}
						rows={1}
						className="min-h-8 min-w-0 flex-1 resize-none border-0 bg-transparent px-1 py-1.5 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
						style={{ maxHeight: COMPOSER_MAX_HEIGHT_PX }}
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
						hasText={hasText}
						toAll={!!props.isBroadcastThread && hasText}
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
