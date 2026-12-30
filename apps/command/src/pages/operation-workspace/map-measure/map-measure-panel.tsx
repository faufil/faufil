import { Ruler } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { PhoneMeasureSheet } from '../phone/phone-measure-sheet'
import { BetweenTableView } from './between-table'
import type { MeasureView } from './measure-tab'
import { MeasureTabBody } from './measure-tab-body'
import { TabList } from './measure-tab-list'

// Beside Calques (left 60px + 36px + 8px): see map-search-placement.tsx's gutter.
const TRIGGER_CLASS =
	'absolute top-4 left-[104px] z-40 flex size-9 items-center justify-center rounded-lg shadow-md ring-1 ring-foreground/10'

// The « Mesurer » button and its panel over the map: Distance, and « Entre moyens » and
// « Zone d'accès » when the map gives its Moyens.
// « Ouvrir le tableau » puts the table at the bottom of the map in the panel's place.
// On a phone the button is with the map's round ones, the panel over the tab's.
export function MapMeasureControls({ measure }: { measure: MeasureView }) {
	const { t } = useTranslation()
	const { tab, setTab, between, table } = measure
	const tabs = tab && setTab && between ? { tab, setTab, between } : undefined
	if (!measure.available) return null
	if (measure.phone) return measure.active ? <PhoneMeasureSheet measure={measure} /> : null
	return (
		<>
			<button
				type="button"
				aria-label={t('workspace.map.measure.trigger')}
				title={t('workspace.map.measure.trigger')}
				aria-pressed={measure.active}
				data-testid="map-measure-trigger"
				onClick={measure.toggle}
				className={cn(
					TRIGGER_CLASS,
					measure.active
						? 'bg-primary text-primary-foreground'
						: 'bg-popover text-popover-foreground hover:bg-accent',
				)}
			>
				<Ruler className="size-4" />
			</button>
			{measure.active && table?.open && <BetweenTableView table={table} />}
			{measure.active && !table?.open && (
				<section
					aria-label={t('workspace.map.measure.trigger')}
					data-testid="map-measure-panel"
					className="absolute top-[62px] left-4 z-40 w-[316px] overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
				>
					<TabList tabs={tabs} />
					<div role="tabpanel">
						<MeasureTabBody measure={tabs ? measure : { ...measure, tab: 'distance' }} />
					</div>
				</section>
			)}
		</>
	)
}
