import type { CommandReleaseNote, ReleaseNoteLine } from '@faufil/i18n'
import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useTranslation } from 'react-i18next'

import { DOCS_BASE_URL } from '@/lib/docs-links'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

import { RELEASE_NOTE_ICON_COMPONENTS } from './whats-new-icons'

const RELEASE_NOTES_DOCS_URL = `${DOCS_BASE_URL}/ressources/notes-de-version`

/** The note's text in the app's language, French otherwise. */
export function releaseNoteText(line: ReleaseNoteLine, language: string): string {
	return language.startsWith('en') ? line.en : line.fr
}

// The weeks, newest first, on the right under the header; the whole screen on a phone.
// A dialog without a veil: Radix keeps the focus inside, Escape closes it.
export function WhatsNewPanel({
	open,
	onOpenChange,
	notes,
	onReturnFocus,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	notes: readonly CommandReleaseNote[]
	onReturnFocus: () => void
}) {
	const { t, i18n } = useTranslation()
	const compact = useCompactLayout()
	const weekFormat = new Intl.DateTimeFormat(i18n.language, {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC',
	})

	return (
		<DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Content
					aria-describedby={undefined}
					// The panel itself takes the focus: a ring on its close button reads as a warning.
					onOpenAutoFocus={(event) => {
						event.preventDefault()
						;(event.currentTarget as HTMLElement).focus()
					}}
					onCloseAutoFocus={(event) => {
						event.preventDefault()
						onReturnFocus()
					}}
					className={cn(
						'fixed right-0 bottom-0 z-50 flex flex-col overflow-y-auto bg-card text-card-foreground outline-none',
						compact ? 'top-0 left-0' : 'top-14 w-[430px] border-l shadow-xl',
					)}
				>
					<div className="flex items-center justify-between px-6 py-4">
						<DialogPrimitive.Title className="font-heading text-xl font-semibold">
							{t('whatsNew.title')}
						</DialogPrimitive.Title>
						<DialogPrimitive.Close
							aria-label={t('common.close')}
							className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
						>
							<X className="size-5" aria-hidden="true" />
						</DialogPrimitive.Close>
					</div>
					{notes.map((note) => (
						<section key={note.week} className="flex flex-col gap-3.5 border-t px-6 py-5">
							<h2 className="font-heading text-base font-semibold">
								{t('whatsNew.week', {
									date: weekFormat.format(Date.parse(`${note.week}T00:00:00Z`)),
								})}
							</h2>
							<ul className="flex flex-col gap-3">
								{note.lines.map((line) => {
									const Icon = RELEASE_NOTE_ICON_COMPONENTS[line.icon]
									const text = releaseNoteText(line, i18n.language)
									return (
										<li key={text} className="flex items-center gap-3">
											<span className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
												<Icon className="size-[17px]" aria-hidden="true" />
											</span>
											<span className="text-[15px] leading-snug">{text}</span>
										</li>
									)
								})}
							</ul>
						</section>
					))}
					<div className="border-t px-6 py-5">
						<a
							href={RELEASE_NOTES_DOCS_URL}
							target="_blank"
							rel="noreferrer"
							className="font-bold text-primary text-sm hover:underline"
						>
							{t('whatsNew.fullNotes')}
						</a>
					</div>
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	)
}
