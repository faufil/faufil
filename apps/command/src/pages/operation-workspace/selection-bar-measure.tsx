import { Ruler, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'

import type { MeasureEntries } from './map-measure/measure-entries'
import { BAR_BUTTON } from './selection-bar-more-menu'

type Props = { measure: MeasureEntries; assetIds: string[] }

// « Mesurer »: « Entre moyens » among the Moyens selected. « Zone d'accès »: those ticked.
// Both take the selection as it is at the click.
export function SelectionMeasureButtons({ measure, assetIds }: Props) {
	const { t } = useTranslation()
	return (
		<>
			<button
				type="button"
				data-bar-fit="measure"
				data-testid="selection-bar-measure"
				className={BAR_BUTTON}
				onClick={() => measure.betweenAmong(assetIds)}
			>
				<Ruler className="size-3.5" />
				{t('workspace.map.measure.trigger')}
			</button>
			<button
				type="button"
				data-bar-fit="measure"
				data-testid="selection-bar-access"
				className={BAR_BUTTON}
				disabled={!assetIds.some(measure.hasArea)}
				onClick={() => measure.accessOf(assetIds)}
			>
				<Timer className="size-3.5" />
				{t('workspace.map.measure.tabAccess')}
			</button>
		</>
	)
}

// The same two, at the top of « ⋯ » when the bar has no room for them.
export function SelectionMeasureItems({ measure, assetIds }: Props) {
	const { t } = useTranslation()
	return (
		<>
			<DropdownMenuItem
				data-testid="selection-bar-measure"
				onSelect={() => measure.betweenAmong(assetIds)}
			>
				<Ruler />
				{t('workspace.map.measure.trigger')}
			</DropdownMenuItem>
			<DropdownMenuItem
				data-testid="selection-bar-access"
				disabled={!assetIds.some(measure.hasArea)}
				onSelect={() => measure.accessOf(assetIds)}
			>
				<Timer />
				{t('workspace.map.measure.tabAccess')}
			</DropdownMenuItem>
			<DropdownMenuSeparator />
		</>
	)
}
