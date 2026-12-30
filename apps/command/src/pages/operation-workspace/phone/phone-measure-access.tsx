import { MAP_MEASURE_AREA_MINUTES } from '@faufil/domain'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { type AreaRow, areaNotes, checkedFirst } from '../map-measure/access-area-model'
import { rowValue } from '../map-measure/access-area-tab'
import type { AccessAreas } from '../map-measure/use-access-areas'
import { PhoneMeasureFooter } from './phone-measure-parts'

// « Zone d'accès » on a phone: the desktop's tab at a finger's size. The desktop's tooltips are
// written under the list, one line each, when they apply. « Suivre les moyens » stays at the bottom.

const BOX = 'size-6 flex-none accent-primary'

function AreaItem({ row, now, onToggle }: { row: AreaRow; now: number; onToggle: () => void }) {
	const { t } = useTranslation()
	const value = rowValue(t, row, now)
	return (
		<li>
			<label
				data-testid="map-measure-area-row"
				className={cn(
					'flex min-h-14 items-center gap-4 border-b px-4 text-base',
					row.disabled && 'text-muted-foreground',
				)}
			>
				<input
					type="checkbox"
					className={BOX}
					checked={row.checked}
					disabled={row.disabled}
					onChange={onToggle}
				/>
				<span className="min-w-0 flex-1 truncate">{row.asset.name}</span>
				<span
					className={cn(
						'whitespace-nowrap text-muted-foreground',
						row.state === 'pending' && 'opacity-60',
					)}
				>
					{value.text}
				</span>
			</label>
		</li>
	)
}

function Durations({ areas }: { areas: AccessAreas }) {
	const { t } = useTranslation()
	return (
		<div className="grid grid-cols-4 gap-2">
			{MAP_MEASURE_AREA_MINUTES.map((minutes) => {
				const on = areas.minutes.includes(minutes)
				return (
					<button
						key={minutes}
						type="button"
						aria-pressed={on}
						onClick={() => areas.pickMinutes(minutes)}
						data-testid={`map-measure-area-minutes-${minutes}`}
						className={cn(
							'h-12 rounded-xl border text-base tabular-nums',
							on
								? 'border-foreground bg-foreground font-semibold text-background'
								: 'bg-background',
						)}
					>
						{t('workspace.map.measure.areaMinutes', { minutes })}
					</button>
				)
			})}
		</div>
	)
}

export function PhoneMeasureAccess({ areas }: { areas: AccessAreas }) {
	const { t } = useTranslation()
	// Leaving the tab takes the Moyen put forward with it, as on the desktop.
	const onHover = useRef(areas.onHoverAsset)
	onHover.current = areas.onHoverAsset
	useEffect(() => () => onHover.current(null), [])
	const { done, total } = areas.progress
	const key = (name: string) => t(`workspace.map.measure.${name}`)
	return (
		<>
			<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3">
				<div className="flex flex-col gap-2 px-4 pt-3">
					<Durations areas={areas} />
					<div className="flex min-h-11 items-center gap-3 text-base">
						<span className="text-muted-foreground" data-testid="map-measure-area-count">
							{t('workspace.map.measure.areaCount', { count: total })}
							{done < total && ` · ${t('workspace.map.measure.areaProgress', { done, total })}`}
						</span>
						<button
							type="button"
							onClick={areas.allChecked ? areas.uncheckAll : areas.checkAll}
							className="ml-auto min-h-11 font-bold text-primary"
						>
							{key(areas.allChecked ? 'uncheckAll' : 'checkAll')}
						</button>
					</div>
				</div>
				<ul>
					{checkedFirst(areas.rows, areas.first).map((row) => (
						<AreaItem
							key={row.asset.id}
							row={row}
							now={areas.now}
							onToggle={() => areas.toggle(row.asset.id)}
						/>
					))}
				</ul>
				{areaNotes(areas.rows).map((note) => (
					<p key={note} className="px-4 pt-3 text-sm text-muted-foreground">
						{key(note)}
					</p>
				))}
			</div>
			<PhoneMeasureFooter>
				<label className="flex min-h-11 items-center gap-4 text-base">
					<input
						type="checkbox"
						className={BOX}
						checked={areas.follow}
						onChange={(event) => areas.setFollow(event.target.checked)}
						data-testid="map-measure-area-follow"
					/>
					{key('areaFollow')}
				</label>
			</PhoneMeasureFooter>
		</>
	)
}
