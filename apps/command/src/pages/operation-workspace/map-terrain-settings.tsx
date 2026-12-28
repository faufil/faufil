import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { TERRAIN_EXAGGERATIONS, isTerrainExaggeration } from '@/lib/map-terrain'

import type { MapTerrain } from './use-map-terrain'

export type { MapTerrain }

const MAX_EXAGGERATION = TERRAIN_EXAGGERATIONS[TERRAIN_EXAGGERATIONS.length - 1]

// The « 3D » box of the map's Réglages, and once ticked the relief's exaggeration.
export function MapTerrainSettings({ terrain }: { terrain: MapTerrain }) {
	const { t, i18n } = useTranslation()
	const sliderId = useId()
	const factor = new Intl.NumberFormat(i18n.language).format(terrain.exaggeration)
	if (!terrain.available) return null
	return (
		<div className="flex flex-col gap-1.5">
			<label className="flex items-center gap-2 text-sm">
				<input
					type="checkbox"
					checked={terrain.enabled}
					onChange={(event) => terrain.setEnabled(event.target.checked)}
				/>
				{t('workspace.map.terrain.toggle')}
			</label>
			{terrain.enabled && (
				<div className="flex flex-col gap-1">
					<label htmlFor={sliderId} className="flex justify-between text-xs text-muted-foreground">
						<span>{t('workspace.map.terrain.exaggeration')}</span>
						<span>×{factor}</span>
					</label>
					<input
						id={sliderId}
						type="range"
						min={TERRAIN_EXAGGERATIONS[0]}
						max={MAX_EXAGGERATION}
						step={0.5}
						value={terrain.exaggeration}
						aria-valuetext={`×${factor}`}
						onChange={(event) => {
							const value = Number(event.target.value)
							if (isTerrainExaggeration(value)) terrain.setExaggeration(value)
						}}
					/>
				</div>
			)}
		</div>
	)
}
