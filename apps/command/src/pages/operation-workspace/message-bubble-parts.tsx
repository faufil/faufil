import { Bell } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { QuotePreview } from './message-reply'

export function UrgentTag() {
	const { t } = useTranslation()
	return (
		<span className="inline-flex items-center gap-1 self-start rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
			<Bell className="size-3" aria-hidden />
			{t('workspace.messages.urgent')}
		</span>
	)
}

const QUOTE_CLASS = 'rounded-md bg-black/5 px-2 py-1 text-left text-xs dark:bg-white/10'

// The quote sits inside the bubble, as a flat tint without a border;
// a click brings the quoted message into view. A send not yet on the server
// shows its quote without the click, the quoted message may not be in this fil.
export function BubbleQuote({
	quote,
	onClick,
}: { quote: QuotePreview | null; onClick?: (messageId: string) => void }) {
	const { t } = useTranslation()
	if (!quote) {
		return (
			<span className={cn(QUOTE_CLASS, 'italic')}>{t('workspace.messages.quoteUnavailable')}</span>
		)
	}
	const content = (
		<>
			<span className="block font-semibold">{quote.author}</span>
			<span className="line-clamp-2">{quote.text}</span>
		</>
	)
	if (!onClick) return <span className={QUOTE_CLASS}>{content}</span>
	return (
		<button
			type="button"
			onClick={() => onClick(quote.id)}
			className={cn(
				QUOTE_CLASS,
				'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
			)}
		>
			{content}
		</button>
	)
}
