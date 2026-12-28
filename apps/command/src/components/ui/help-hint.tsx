import { CircleHelp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HELP_LEARN_MORE_URL } from '@/lib/docs-links'
import { helpTriggerProps } from '@/lib/use-help-trigger'
import { cn } from '@/lib/utils'
import { HelpPopoverContent } from './help-popover-content'
import { Popover, PopoverTrigger } from './popover'

type HelpHintProps = (
	| {
			// i18n key whose `.title`/`.body` children carry the hint's content — lives
			// in its own feature namespace (`workspace.parametres.*`, …), never in
			// `glossary.*` (glossary is for a domain term, this is
			// screen-specific help).
			i18nKey: string
			term?: never
	  }
	| {
			i18nKey?: never
			// Glossary term (`glossary.<term>`), for a "?" trigger over one of the
			// seven domain terms the glossary keeps. Reads `.term` for the button's own
			// label and `.body` for the panel.
			term: string
	  }
) & { className?: string }

// A discreet "?" button, the only help trigger App PC still poses:
// usually a setting's consequence or an action's effect (`i18nKey`), or a domain
// term the surrounding text never spells out (`term`) — the trigger's shape is what
// HelpHint owns, not which namespace its content comes from. Never a bare clickable
// <div>, and never nested inside another button or a <label> bound to a field (both
// would break its own aria-label and the ancestor's semantics). 24 px to click, drawn at 16 px:
// the negative margin keeps the line where it was.
export function HelpHint({ i18nKey, term, className }: HelpHintProps) {
	const { t } = useTranslation()
	const title = term ? t(`glossary.${term}.term`) : t(`${i18nKey}.title`)
	const body = term ? t(`glossary.${term}.body`) : t(`${i18nKey}.body`)
	const learnMoreHref = HELP_LEARN_MORE_URL[term ?? i18nKey ?? '']

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label={title}
					className={cn(
						'-m-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
						className,
					)}
					{...helpTriggerProps}
				>
					<CircleHelp className="size-4" aria-hidden="true" />
				</button>
			</PopoverTrigger>
			<HelpPopoverContent title={title} body={body} learnMoreHref={learnMoreHref} />
		</Popover>
	)
}
