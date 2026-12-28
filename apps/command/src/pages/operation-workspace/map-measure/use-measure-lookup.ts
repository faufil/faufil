import { useMemo } from 'react'

import type { PoiRow } from '../dialogs'
import type { AssetRow, LivePosition } from '../operation-map-types'
import type { MeasureLookup } from './measure-model'

const pick = ({ lat, lon }: { lat: number; lon: number }) => ({ lat, lon })

// Where the Distance tab finds a snapped Moyen or POI. A few points at most: a
// search through the lists costs nothing.
export function useMeasureLookup(
	positions: Record<string, LivePosition>,
	assets: AssetRow[],
	pois: PoiRow[] | undefined,
): MeasureLookup {
	return useMemo<MeasureLookup>(
		() => ({
			asset: (id) => {
				const [position, asset] = [positions[id], assets.find((row) => row.id === id)]
				return position && asset ? { ...pick(position), name: asset.name } : undefined
			},
			poi: (id) => {
				const poi = pois?.find((row) => row.id === id)
				const { lat, lon } = poi ?? {}
				return poi && lat != null && lon != null ? { lat, lon, name: poi.name } : undefined
			},
		}),
		[positions, assets, pois],
	)
}
