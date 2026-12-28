import { useTranslation } from 'react-i18next'

import { HelpHint } from '@/components/ui/help-hint'
import { type CrewDisplay, setCrewDisplay, useCrewDisplay } from '@/lib/crew-display-preference'
import { cn } from '@/lib/utils'

const OPTIONS: { value: CrewDisplay; labelKey: string }[] = [
	{ value: 'shape', labelKey: 'workspace.map.dispersedCrewShape' },
	{ value: 'point', labelKey: 'workspace.map.dispersedCrewPoint' },
]

// « Équipage dispersé : Forme / Point » in the map settings popover.
export function CrewDisplayToggle() {
	const { t } = useTranslation()
	const display = useCrewDisplay()
	return (
		<div className="flex flex-col gap-1.5">
			<span className="flex items-center gap-1 text-xs font-medium text-muted-foreground uppercase">
				{t('workspace.map.dispersedCrew')}
				<HelpHint i18nKey="workspace.map.dispersedCrewHelp" />
			</span>
			<div className="flex flex-wrap gap-1.5">
				{OPTIONS.map((option) => (
					<button
						key={option.value}
						type="button"
						data-testid={`crew-display-${option.value}`}
						aria-pressed={display === option.value}
						onClick={() => setCrewDisplay(option.value)}
						className={cn(
							'rounded-md px-2 py-1 text-xs',
							display === option.value
								? 'bg-primary text-primary-foreground'
								: 'bg-muted hover:bg-accent',
						)}
					>
						{t(option.labelKey)}
					</button>
				))}
			</div>
		</div>
	)
}
