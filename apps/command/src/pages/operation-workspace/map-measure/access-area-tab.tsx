import { MAP_MEASURE_AREA_MINUTES } from '@faufil/domain'
import { formatAge } from '@faufil/i18n'
import { memo, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { AreaRow } from './access-area-model'
import type { AccessAreas } from './use-access-areas'

type Translate = ReturnType<typeof useTranslation>['t']

// What the right of a row says: why it is off, or how the zone is counted.
export function rowValue(
	t: Translate,
	row: AreaRow,
	now: number,
): { text: string; title?: string } {
	const key = (name: string) => t(`workspace.map.measure.${name}`)
	if (row.kind === 'none') return { text: key('noRoute') }
	if (row.state === 'unavailable') return { text: key('areaUnavailable') }
	const avoid = row.avoidIgnored ? key('avoidIgnored') : undefined
	if (row.checked && row.asset.stale && row.asset.seenAt) {
		const age = formatAge(t, Math.round((now - row.asset.seenAt.getTime()) / 1000))
		return { text: t('workspace.moyenLine.lastSeen', { age }), title: avoid }
	}
	if (row.kind === 'foot') return { text: key('modeFoot'), title: avoid ?? key('slopeIgnored') }
	return { text: key('areaVehicle'), title: avoid }
}

// Memoized: the panel re-renders with the map, at every camera move.
const AreaItem = memo(function AreaItem(props: {
	row: AreaRow
	now: number
	hovered: boolean
	onToggle: (id: string) => void
	onHover: (id: string | null) => void
}) {
	const { row, onHover } = props
	const { t } = useTranslation()
	const value = rowValue(t, row, props.now)
	const full = row.disabled && row.kind !== 'none'
	const show = () => onHover(row.asset.id)
	const hide = () => onHover(null)
	return (
		<li>
			<label
				title={full ? t('workspace.map.measure.areaLimit') : undefined}
				className={cn(
					'-mx-1.5 flex min-h-[30px] items-center gap-2.5 rounded-md px-1.5 text-[13.5px]',
					props.hovered && 'bg-accent',
					row.disabled && 'text-muted-foreground',
				)}
				{...{ onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide }}
				data-testid="map-measure-area-row"
			>
				<input
					type="checkbox"
					className="size-4 accent-foreground"
					checked={row.checked}
					disabled={row.disabled}
					onChange={() => props.onToggle(row.asset.id)}
				/>
				<span className="min-w-0 flex-1 truncate">{row.asset.name}</span>
				<span
					title={value.title}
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
})

// « Zone d'accès »: up to three durations, the Moyens ticked, « Suivre les moyens ».
export function AccessAreaTab({ areas }: { areas: AccessAreas }) {
	const { t } = useTranslation()
	// Closing the panel (Escape) unmounts a hovered row without a mouse leave.
	const onHover = useRef(areas.onHoverAsset)
	onHover.current = areas.onHoverAsset
	useEffect(() => () => onHover.current(null), [])
	const { done, total } = areas.progress
	return (
		<div className="flex flex-col gap-3 p-3">
			<div className="grid grid-cols-4 gap-1.5">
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
								'h-9 rounded-lg border text-sm tabular-nums',
								on
									? 'border-foreground bg-foreground text-background'
									: 'bg-background hover:bg-accent',
							)}
						>
							{t('workspace.map.measure.areaMinutes', { minutes })}
						</button>
					)
				})}
			</div>
			<div className="flex items-center gap-2 text-[13px]">
				<span className="text-muted-foreground" data-testid="map-measure-area-count">
					{t('workspace.map.measure.areaCount', { count: total })}
					{done < total && ` · ${t('workspace.map.measure.areaProgress', { done, total })}`}
				</span>
				<button
					type="button"
					onClick={areas.allChecked ? areas.uncheckAll : areas.checkAll}
					className="ml-auto font-semibold text-primary hover:underline"
				>
					{t(`workspace.map.measure.${areas.allChecked ? 'uncheckAll' : 'checkAll'}`)}
				</button>
			</div>
			<ul className="flex max-h-[36vh] flex-col overflow-y-auto">
				{areas.rows.map((row) => (
					<AreaItem
						key={row.asset.id}
						{...{ row, now: areas.now, onToggle: areas.toggle, onHover: areas.onHoverAsset }}
						hovered={areas.hoveredAssetId === row.asset.id}
					/>
				))}
			</ul>
			<label className="flex items-center gap-2.5 border-t pt-3 text-[13.5px]">
				<input
					type="checkbox"
					className="size-4 accent-foreground"
					checked={areas.follow}
					onChange={(event) => areas.setFollow(event.target.checked)}
					data-testid="map-measure-area-follow"
				/>
				{t('workspace.map.measure.areaFollow')}
			</label>
		</div>
	)
}
