import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { MeasureTab, MeasureView } from '../map-measure/measure-tab'
import { useOperationWorkspace } from '../workspace-context'
import { PhoneMeasureAccess } from './phone-measure-access'
import { PhoneMeasureBetween } from './phone-measure-between'
import { PhoneMeasureDistance } from './phone-measure-distance'
import { SHEET_CSS_HEIGHT, nextSheetHeight } from './phone-sheet'
import { SheetHandle } from './phone-tab-frame'
import { useSheetDrag } from './use-sheet-drag'

// « Mesurer » on a phone: its panel takes the place of the tab's, at the same three heights,
// above the bottom bar. The tab's panel stays mounted under it. Each tab name stays on one line:
// the three fit in 360 px.

const TABS: { tab: MeasureTab; key: string }[] = [
	{ tab: 'distance', key: 'tabDistance' },
	{ tab: 'between', key: 'tabBetween' },
	{ tab: 'access', key: 'tabAccess' },
]

// As the tab's panel (phone-layout.ts), one layer above it.
const SHEET_CLASS =
	'absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-xl border-t bg-background shadow-lg touch-none transition-[height] duration-200 ease-out **:overscroll-contain data-dragging:transition-none motion-reduce:transition-none'

/** In the row of the map and the tab's panel (operation-detail-page.tsx). */
function useMapLayoutRow(measure: MeasureView): HTMLElement | null {
	const [row, setRow] = useState<HTMLElement | null>(null)
	const { mapRef } = measure
	useEffect(() => {
		const container = mapRef?.current?.getContainer()
		setRow(container?.closest<HTMLElement>('[data-map-layout]') ?? null)
	}, [mapRef])
	return row
}

function shownTab({ tab, between, access }: MeasureView): MeasureTab {
	if (tab === 'between' && between) return 'between'
	if (tab === 'access' && access) return 'access'
	return 'distance'
}

function TabBody({ measure, tab }: { measure: MeasureView; tab: MeasureTab }) {
	if (tab === 'between' && measure.between) {
		return <PhoneMeasureBetween measure={measure} between={measure.between} />
	}
	if (tab === 'access' && measure.access) return <PhoneMeasureAccess areas={measure.access} />
	return <PhoneMeasureDistance measure={measure} />
}

export function PhoneMeasureSheet({ measure }: { measure: MeasureView }) {
	const { t } = useTranslation()
	const { sheetHeight, setSheetHeight } = useOperationWorkspace().phoneSheet
	const frameRef = useRef<HTMLDivElement>(null)
	const drag = useSheetDrag(frameRef, setSheetHeight)
	const row = useMapLayoutRow(measure)
	const tab = shownTab(measure)
	if (!row) return null
	return createPortal(
		<section
			ref={frameRef}
			aria-label={t('workspace.map.measure.trigger')}
			data-testid="phone-measure-sheet"
			className={SHEET_CLASS}
			style={{ height: SHEET_CSS_HEIGHT[sheetHeight] }}
			{...drag}
		>
			<SheetHandle height={sheetHeight} onClick={() => setSheetHeight(nextSheetHeight)} />
			<div className="flex flex-none items-stretch border-b pr-1">
				<div role="tablist" className="flex min-w-0 flex-1">
					{TABS.map(({ tab: value, key }) => (
						<button
							key={value}
							type="button"
							role="tab"
							aria-selected={tab === value}
							data-testid={`phone-measure-tab-${value}`}
							onClick={() => measure.setTab?.(value)}
							className={cn(
								'min-h-12 flex-auto whitespace-nowrap border-b-2 px-1.5 text-base',
								tab === value
									? 'border-primary font-semibold text-primary'
									: 'border-transparent text-muted-foreground',
							)}
						>
							{t(`workspace.map.measure.${key}`)}
						</button>
					))}
				</div>
				<button
					type="button"
					aria-label={t('workspace.map.measure.phone.close')}
					data-testid="phone-measure-close"
					onClick={measure.close}
					className="flex size-12 flex-none items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
				>
					<X className="size-6" aria-hidden="true" />
				</button>
			</div>
			<TabBody measure={measure} tab={tab} />
		</section>,
		row,
	)
}
