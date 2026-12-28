import { useTranslation } from 'react-i18next'

import { PopoverContent } from './popover'

interface HelpPopoverContentProps {
	title: string
	body: string
	// Undefined when no docs page treats the notion yet; a missing
	// link beats one to a page that says nothing about it.
	learnMoreHref?: string
}

// The panel HelpHint opens: same title/body layout regardless of
// call site.
export function HelpPopoverContent({ title, body, learnMoreHref }: HelpPopoverContentProps) {
	const { t } = useTranslation()
	return (
		<PopoverContent className="w-64">
			<p className="text-sm font-semibold text-foreground">{title}</p>
			<p className="mt-1 text-sm text-muted-foreground">{body}</p>
			{learnMoreHref && (
				<a
					href={learnMoreHref}
					target="_blank"
					rel="noreferrer"
					className="mt-2 inline-block text-sm text-primary underline-offset-2 hover:underline"
				>
					{t('common.learnMore')}
				</a>
			)}
		</PopoverContent>
	)
}
