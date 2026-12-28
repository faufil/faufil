import { Reply, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import type { QuotePreview } from './message-reply'
import type { MessageLockedReason } from './messages-panel-helpers'

// The message being answered, above the field, with a cross to drop it.
export function ComposerReplyQuote({
	quote,
	onCancel,
}: { quote: QuotePreview; onCancel: () => void }) {
	const { t } = useTranslation()
	return (
		<div className="mx-1 mt-1 flex items-center gap-2 rounded-lg bg-muted px-2 py-1">
			<Reply className="size-4 shrink-0 text-muted-foreground" aria-hidden />
			<div className="min-w-0 flex-1 text-xs">
				<span className="block truncate font-semibold">{quote.author}</span>
				<span className="block truncate text-muted-foreground">{quote.text}</span>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label={t('workspace.messages.cancelReply')}
				onClick={onCancel}
				className="size-7 shrink-0"
			>
				<X className="size-4" />
			</Button>
		</div>
	)
}

// « Lecture seule » in place of the field; why, in the tooltip.
export function ComposerReadOnly({ reason }: { reason: MessageLockedReason }) {
	const { t } = useTranslation()
	return (
		<div className="p-2">
			<Tooltip>
				<TooltipTrigger asChild>
					{/* A button so the keyboard reaches the tooltip too; it does nothing else. */}
					<button
						type="button"
						className="w-full cursor-default rounded-xl bg-muted py-2 text-center text-sm text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					>
						{t('workspace.messages.readOnly')}
					</button>
				</TooltipTrigger>
				<TooltipContent className="max-w-64">
					{t(`workspace.messages.locked.${reason}`)}
				</TooltipContent>
			</Tooltip>
		</div>
	)
}
