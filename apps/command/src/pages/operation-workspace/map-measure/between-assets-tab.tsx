import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../asset-row-secondary-line'
import { BETWEEN_MODES, NearestItem, OpenTableButton } from './between-assets-parts'
import { BetweenScope } from './between-scope'
import { MeasureSegmented } from './measure-segmented'
import { TargetSelect, TowardList } from './toward-target-list'
import type { BetweenAssets } from './use-between-assets'

// « Entre moyens », toward « Tous les moyens »: the nearest of each Moyen,
// the nearest pairs first. Toward one target: toward-target-list.tsx.
export function BetweenAssetsTab({
	between,
	onOpenTable,
}: {
	between: BetweenAssets
	onOpenTable?: () => void // « Ouvrir le tableau », toward « Tous les moyens »
}) {
	const { t } = useTranslation()
	const now = useNow()
	// Closing the panel (Escape) unmounts a hovered or focused row without a mouse leave or a blur.
	const onHover = useRef(between.onHoverAsset)
	onHover.current = between.onHoverAsset
	useEffect(() => () => onHover.current(null), [])
	const hoveredId = between.hovered?.[0]?.from.id
	return (
		<div className="flex flex-col gap-3 p-3">
			<MeasureSegmented modes={BETWEEN_MODES} value={between.mode} onChange={between.setMode} />
			<TargetSelect between={between} />
			<BetweenScope scope={between.scope} />
			{between.tooMany ? (
				<p className="text-sm text-muted-foreground">{t('workspace.map.measure.tooMany')}</p>
			) : between.toward.target.kind !== 'all' ? (
				<TowardList between={between} now={now} />
			) : between.assets.length < 2 ? (
				<p className="text-sm text-muted-foreground">{t('workspace.map.measure.needTwo')}</p>
			) : (
				<div className="flex flex-col gap-1">
					<p className="text-xs text-muted-foreground">
						{t('workspace.map.measure.nearestOfEach')}
					</p>
					<ul className="flex max-h-[36vh] flex-col overflow-y-auto">
						{between.nearest.map((row) => (
							<NearestItem
								key={row.from.id}
								{...{ row, now, mode: between.mode, onHover: between.onHoverAsset }}
								hovered={hoveredId === row.from.id}
							/>
						))}
					</ul>
					{onOpenTable && <OpenTableButton onOpen={onOpenTable} />}
				</div>
			)}
		</div>
	)
}
