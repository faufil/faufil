import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { AimCandidate } from '../map-measure/measure-aim'
import type { MeasureView } from '../map-measure/measure-tab'
import { usePhoneAim } from '../map-measure/use-phone-aim'
import { useOperationWorkspace } from '../workspace-context'

// The pieces both tabs of « Mesurer » share on a phone.

/** The mode switch, at a finger's size. */
export function PhoneSegmented<M extends string>(props: {
	modes: { mode: M; key: string }[]
	value: M
	onChange: (mode: M) => void
}) {
	const { t } = useTranslation()
	return (
		<div className="flex gap-0.5 rounded-xl bg-muted p-1">
			{props.modes.map(({ mode, key }) => (
				<button
					key={mode}
					type="button"
					aria-pressed={props.value === mode}
					onClick={() => props.onChange(mode)}
					className={cn(
						'min-h-11 flex-1 rounded-lg text-base',
						props.value === mode ? 'bg-background font-semibold shadow-sm' : 'text-foreground/80',
					)}
				>
					{t(`workspace.map.measure.${key}`)}
				</button>
			))}
		</div>
	)
}

/** The bar under the tab's list. */
export function PhoneMeasureFooter({ children }: { children: ReactNode }) {
	return <div className="flex flex-none gap-3 border-t px-4 py-3">{children}</div>
}

/**
 * The button that uses the viseur: « Ajouter ce point », « Viser ici », or the name of the
 * Moyen or POI it snapped to. At the high height the map is hidden: the first tap only brings
 * the panel back to medium, so the user sees what the crosshair is on before adding it.
 */
export function PhoneAimButton({
	measure,
	icon,
	label,
	onAim,
}: {
	measure: MeasureView
	icon: ReactNode
	label: (snap: AimCandidate | null) => string
	onAim: (at: { lat: number; lon: number }, snap: AimCandidate | null) => void
}) {
	const { revealMap, sheetHeight } = useOperationWorkspace().phoneSheet
	const map = measure.mapRef?.current?.getMap()
	const aim = usePhoneAim(map, measure.aim ?? [], true)
	return (
		<Button
			className="h-12 min-w-0 flex-1 text-base"
			disabled={!aim}
			data-testid="phone-measure-aim"
			onClick={() => {
				if (sheetHeight === 'high') return revealMap()
				if (aim) onAim(aim.at, aim.snap)
			}}
		>
			{icon}
			<span className="truncate">{label(aim?.snap ?? null)}</span>
		</Button>
	)
}
