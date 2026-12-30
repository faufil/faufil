import { Megaphone, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useWhatsNew } from './whats-new-context'
import { releaseNoteText } from './whats-new-panel'

// At the bottom of the Organization menu while the latest note is new. `mt-auto` pushes it
// down a tall menu; a short window scrolls the menu instead of covering an entry.
export function WhatsNewCard() {
	const { t, i18n } = useTranslation()
	const whatsNew = useWhatsNew()
	if (!whatsNew?.unseen || !whatsNew.latest) return null
	const { latest, openPanel, dismiss } = whatsNew
	const first = latest.lines[0]

	return (
		<div className="mt-auto shrink-0 pt-3">
			<section
				aria-label={t('whatsNew.title')}
				className="flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-md"
			>
				<div className="flex items-center gap-2">
					<Megaphone className="size-4 shrink-0 text-primary" aria-hidden="true" />
					<span className="flex-1 font-heading text-sm font-semibold">{t('whatsNew.title')}</span>
					<button
						type="button"
						aria-label={t('common.close')}
						onClick={dismiss}
						className="-m-1 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					>
						<X className="size-4" aria-hidden="true" />
					</button>
				</div>
				{first && (
					<p className="text-[13px] leading-snug">{releaseNoteText(first, i18n.language)}</p>
				)}
				<button
					type="button"
					onClick={(event) => openPanel(event.currentTarget)}
					className="self-start rounded-sm font-bold text-[13px] text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
				>
					{t('whatsNew.open', { count: latest.lines.length })}
				</button>
			</section>
		</div>
	)
}
