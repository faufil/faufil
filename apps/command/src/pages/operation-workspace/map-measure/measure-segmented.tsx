import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

// The mode switch at the top of a « Mesurer » tab: « Vol d'oiseau », « À pied »…
export function MeasureSegmented<M extends string>(props: {
	modes: { mode: M; key: string }[]
	value: M
	onChange: (mode: M) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex gap-0.5 rounded-[9px] bg-muted p-[3px]">
			{props.modes.map(({ mode, key }) => (
				<button
					key={mode}
					type="button"
					aria-pressed={props.value === mode}
					onClick={() => props.onChange(mode)}
					className={cn(
						'h-8 flex-1 rounded-md text-sm',
						props.value === mode ? 'bg-background font-semibold shadow-sm' : 'text-foreground/80',
					)}
				>
					{t(`workspace.map.measure.${key}`)}
				</button>
			))}
		</div>
	)
}
