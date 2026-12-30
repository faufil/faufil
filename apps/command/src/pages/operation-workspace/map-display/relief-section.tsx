import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { TERRAIN_EXAGGERATIONS, isTerrainExaggeration } from '@/lib/map-terrain'

import type { MapTerrain } from '../use-map-terrain'

// On a phone, the relief's exaggeration lives in « Affichage de la carte », and only while
// the map is in 3D. On the desktop it has its own button beside « 3D » (map-view-3d-control.tsx).
export function ReliefSection({ terrain }: { terrain: MapTerrain }) {
	const { t, i18n } = useTranslation()
	const sliderId = useId()
	if (!terrain.available || !terrain.enabled || terrain.loading) return null
	const factor = new Intl.NumberFormat(i18n.language).format(terrain.exaggeration)
	return (
		<section className="flex flex-col gap-1 border-t border-border pt-2.5">
			<label htmlFor={sliderId} className="flex justify-between font-heading text-base">
				<span className="font-semibold">{t('workspace.map.terrain.relief')}</span>
				<span>×{factor}</span>
			</label>
			<input
				id={sliderId}
				type="range"
				data-testid="map-display-relief"
				className="h-11 w-full accent-primary"
				min={TERRAIN_EXAGGERATIONS[0]}
				max={TERRAIN_EXAGGERATIONS.at(-1)}
				step={0.5}
				value={terrain.exaggeration}
				aria-valuetext={`×${factor}`}
				onChange={(event) => {
					const value = Number(event.target.value)
					if (isTerrainExaggeration(value)) terrain.setExaggeration(value)
				}}
			/>
		</section>
	)
}
