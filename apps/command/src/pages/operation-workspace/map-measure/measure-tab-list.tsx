import { type LucideIcon, Ruler, Timer, Waypoints } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { MeasureTab, MeasureTabs } from './measure-tab'

const TABS: { tab: MeasureTab; key: string; Icon: LucideIcon }[] = [
	{ tab: 'distance', key: 'tabDistance', Icon: Ruler },
	{ tab: 'between', key: 'tabBetween', Icon: Waypoints },
	{ tab: 'access', key: 'tabAccess', Icon: Timer },
]

export function TabList({ tabs }: { tabs: MeasureTabs | undefined }) {
	const { t } = useTranslation()
	const current = tabs?.tab ?? 'distance'
	return (
		<div role="tablist" className="flex border-b">
			{TABS.filter(({ tab }) => tabs || tab === 'distance').map(({ tab, key, Icon }) => (
				<button
					key={tab}
					type="button"
					role="tab"
					aria-selected={current === tab}
					data-testid={`map-measure-tab-${tab}`}
					onClick={() => tabs?.setTab(tab)}
					className={cn(
						'flex flex-1 flex-col items-center gap-1 border-b-2 py-2.5 text-sm',
						current === tab
							? 'border-primary font-semibold text-primary'
							: 'border-transparent text-muted-foreground hover:text-foreground',
					)}
				>
					<Icon className="size-4" />
					{t(`workspace.map.measure.${key}`)}
				</button>
			))}
		</div>
	)
}
