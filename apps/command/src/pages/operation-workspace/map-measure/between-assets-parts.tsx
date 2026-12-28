import { Table } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { BetweenMode, NearestRow } from './between-assets-model'
import { betweenLinkText } from './between-link-text'

// The pieces of « Entre moyens » shared by its panel tab and its table.

export const BETWEEN_MODES: { mode: BetweenMode; key: string }[] = [
	{ mode: 'crow', key: 'modeCrow' },
	{ mode: 'travel', key: 'modeTravel' },
]

// Memoized: the panel re-renders with the map, at every camera move.
export const NearestItem = memo(function NearestItem(props: {
	row: NearestRow
	mode: BetweenMode
	hovered: boolean
	onHover: (assetId: string | null) => void
	now: number
}) {
	const { row, hovered, onHover } = props
	const { t, i18n } = useTranslation()
	const value = row.link && betweenLinkText(t, props.mode, row.link, i18n.language, props.now)
	// A button: Tab reaches each row, and focus shows the Moyen's lines as hovering does.
	const show = () => onHover(row.from.id)
	const hide = () => onHover(null)
	return (
		<li>
			<button
				type="button"
				className={cn(
					'-mx-1.5 flex min-h-[30px] w-[calc(100%+0.75rem)] items-center gap-2 rounded-md px-1.5 text-left text-[13.5px]',
					hovered && 'bg-accent',
				)}
				{...{ onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, onClick: show }}
				data-testid="map-measure-nearest"
			>
				<span className="min-w-0 flex-1 truncate">
					{row.from.name}
					{row.to && <span className="text-muted-foreground"> → {row.to.name}</span>}
				</span>
				{value && (
					<span
						title={value.title}
						className={cn('whitespace-nowrap tabular-nums', value.muted && 'text-muted-foreground')}
					>
						{value.text}
						{value.title && <span className="sr-only"> ({value.title})</span>}
					</span>
				)}
			</button>
		</li>
	)
})

// The table at the bottom of the map, toward « Tous les moyens ».
export function OpenTableButton({ onOpen }: { onOpen: () => void }) {
	const { t } = useTranslation()
	return (
		<button
			type="button"
			onClick={onOpen}
			data-testid="map-measure-open-table"
			className="mt-2 inline-flex h-8 items-center gap-1.5 self-start rounded-lg border bg-background px-2.5 text-[13px] hover:bg-accent"
		>
			<Table className="size-3.5" />
			{t('workspace.map.measure.openTable')}
		</button>
	)
}
