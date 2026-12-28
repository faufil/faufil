import { Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { LEVELS, VISIBILITY_ICON } from '../journal-entry-row'
import { LEVEL_BADGE } from '../journal-panel'
import { type JournalFeed, MANUAL_VISIBILITY_OPTIONS } from '../use-journal-feed'

const CHIP = 'flex h-11 items-center justify-center gap-1.5 rounded-full text-base'
const CHIP_OFF = 'border text-foreground active:bg-muted'
const CHIP_ON = 'bg-primary text-primary-foreground'

// The composer at the bottom of the phone Journal: the level, the scope, then
// the field and « envoyer ». The field is 16 px: Safari on iPhone zooms on a smaller one.
export function PhoneJournalComposer({ composer }: { composer: JournalFeed['composer'] }) {
	const { t } = useTranslation()
	const { draft, setDraft, visibility, setVisibility, level, setLevel } = composer

	return (
		<div className="flex flex-none flex-col gap-2 border-t bg-background p-3">
			<span className="text-sm font-medium text-muted-foreground">
				{t('workspace.journal.levelLabel')}
			</span>
			<div className="flex gap-1.5">
				<button
					type="button"
					aria-pressed={level === null}
					onClick={() => setLevel(null)}
					className={cn(CHIP, 'flex-[1.6] px-3', level === null ? CHIP_ON : CHIP_OFF)}
				>
					{t('workspace.journal.levelNone')}
				</button>
				{LEVELS.map((option) => (
					<button
						key={option}
						type="button"
						aria-pressed={level === option}
						aria-label={t(`workspace.journal.level.${option}`)}
						onClick={() => setLevel(option)}
						className={cn(
							CHIP,
							'flex-1 tabular-nums',
							level === option ? LEVEL_BADGE[option] : CHIP_OFF,
						)}
					>
						{option}
					</button>
				))}
			</div>
			<div className="flex gap-2">
				{MANUAL_VISIBILITY_OPTIONS.map((option) => {
					const Icon = VISIBILITY_ICON[option]
					return (
						<button
							key={option}
							type="button"
							aria-pressed={visibility === option}
							onClick={() => setVisibility(option)}
							className={cn(CHIP, 'flex-1', visibility === option ? CHIP_ON : CHIP_OFF)}
						>
							<Icon className="size-4" />
							{t(`workspace.journal.visibility.${option}`)}
						</button>
					)
				})}
			</div>
			<form
				className="flex gap-2"
				onSubmit={(event) => {
					event.preventDefault()
					composer.send()
				}}
			>
				<input
					value={draft}
					onChange={(event) => setDraft(event.target.value)}
					enterKeyHint="send"
					placeholder={t('workspace.journal.composerPlaceholder')}
					aria-label={t('workspace.journal.composerPlaceholder')}
					className="h-12 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
				/>
				<button
					type="submit"
					disabled={!composer.canSend}
					aria-label={t('workspace.journal.send')}
					className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-60"
				>
					<Send className="size-5" />
				</button>
			</form>
		</div>
	)
}
