import { memo, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { BetweenMode } from './between-assets-model'
import { towardRowText } from './toward-row-text'
import type { MeasureTarget, TowardRow } from './toward-target-model'
import type { BetweenAssets } from './use-between-assets'

export function targetValue(target: MeasureTarget): string {
	return target.kind === 'all' || target.kind === 'point'
		? target.kind
		: `${target.kind}:${target.id}`
}

export function parseTarget(value: string): MeasureTarget {
	if (value === 'point') return { kind: 'point', at: null }
	const [kind, id] = value.split(':')
	if ((kind === 'poi' || kind === 'asset') && id) return { kind, id }
	return { kind: 'all' }
}

// « Vers »'s choices: every Moyen, a point on the map, a POI or a Moyen.
export function TargetOptions({ between }: { between: BetweenAssets }) {
	const { t } = useTranslation()
	const { pois } = between.toward
	return (
		<>
			<option value="all">{t('workspace.map.measure.towardAll')}</option>
			<option value="point">{t('workspace.map.measure.towardPoint')}</option>
			{pois.length > 0 && (
				<optgroup label={t('workspace.map.measure.towardPois')}>
					{pois.map((poi) => (
						<option key={poi.id} value={`poi:${poi.id}`}>
							{poi.name}
						</option>
					))}
				</optgroup>
			)}
			<optgroup label={t('workspace.map.measure.towardAssets')}>
				{between.assets.map((asset) => (
					<option key={asset.id} value={`asset:${asset.id}`}>
						{asset.name}
					</option>
				))}
			</optgroup>
		</>
	)
}

export function TargetSelect({ between }: { between: BetweenAssets }) {
	const { t } = useTranslation()
	const { toward } = between
	return (
		<label className="flex items-center gap-2.5 text-sm">
			<span className="text-muted-foreground">{t('workspace.map.measure.toward')}</span>
			<select
				className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-sm"
				data-testid="map-measure-target"
				value={targetValue(toward.target)}
				onChange={(event) => toward.setTarget(parseTarget(event.target.value))}
			>
				<TargetOptions between={between} />
			</select>
		</label>
	)
}

// Memoized: the panel re-renders with the map, at every camera move.
const TowardItem = memo(function TowardItem(props: {
	row: TowardRow
	mode: BetweenMode
	hovered: boolean
	now: number
	onHover: (assetId: string | null) => void
	onSelect: (assetId: string) => void
}) {
	const { row, onHover } = props
	const { t, i18n } = useTranslation()
	const value = towardRowText(t, props.mode, row, i18n.language, props.now)
	const show = () => onHover(row.asset.id)
	const hide = () => onHover(null)
	return (
		<li>
			<button
				type="button"
				className={cn(
					'-mx-1.5 flex min-h-[30px] w-[calc(100%+0.75rem)] items-center gap-2 rounded-md px-1.5 text-left text-[13.5px]',
					props.hovered && 'bg-accent',
				)}
				{...{ onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide }}
				onClick={() => props.onSelect(row.asset.id)}
				data-testid="map-measure-toward"
			>
				<span className="min-w-0 flex-1 truncate">{row.asset.name}</span>
				<span
					title={value.title}
					className={cn('whitespace-nowrap tabular-nums', value.muted && 'text-muted-foreground')}
				>
					{value.text}
					{value.title && <span className="sr-only"> ({value.title})</span>}
				</span>
			</button>
		</li>
	)
})

// The Moyens toward the target, the fastest (or the nearest) first, 20 at a time.
export function TowardList({ between, now }: { between: BetweenAssets; now: number }) {
	const { t } = useTranslation()
	const { toward, mode } = between
	const { setPointerOnList } = toward
	// Closing the panel (Escape) unmounts the list without a mouse leave.
	useEffect(() => () => setPointerOnList(false), [setPointerOnList])
	if (toward.waitingForClick) {
		return <p className="text-sm text-muted-foreground">{t('workspace.map.measure.placePoint')}</p>
	}
	if (toward.loading) return <p className="text-sm text-muted-foreground">…</p>
	if (toward.rows.length === 0) {
		return <p className="text-sm text-muted-foreground">{t('workspace.map.measure.noOther')}</p>
	}
	return (
		<div className="flex flex-col gap-1">
			<p className="text-xs text-muted-foreground">
				{t(
					mode === 'travel'
						? 'workspace.map.measure.fastestFirst'
						: 'workspace.map.measure.nearestFirst',
				)}
			</p>
			<ul
				className="flex max-h-[36vh] flex-col overflow-y-auto"
				onMouseEnter={() => toward.setPointerOnList(true)}
				onMouseLeave={() => toward.setPointerOnList(false)}
			>
				{toward.rows.map((row) => (
					<TowardItem
						key={row.asset.id}
						{...{ row, mode, now, onHover: between.onHoverAsset, onSelect: between.onSelectAsset }}
						hovered={between.hoveredAssetId === row.asset.id}
					/>
				))}
			</ul>
			{toward.more && (
				<Button variant="outline" size="sm" className="self-start" onClick={toward.showMore}>
					{t('workspace.map.measure.showMore')}
				</Button>
			)}
		</div>
	)
}
