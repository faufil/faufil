import type { PoiRow } from '../dialogs'
import type { AssetRow, LivePosition } from '../operation-map-types'
import type { MeasurePoint } from './measure-model'

// The viseur of « Mesurer » on a phone, without React: a finger hides what it touches, so a
// point is added at the middle of the visible map, where the viseur is. Near a Moyen or a POI
// the viseur takes its place instead, as a click on it would.

/** Under this distance on screen, in px, the viseur snaps to the Moyen or the POI. */
export const AIM_SNAP_PX = 20

export type AimCandidate = {
	kind: 'asset' | 'poi'
	id: string
	name: string
	lat: number
	lon: number
}

type ScreenPoint = { x: number; y: number }

/** The Moyens shown on the map and the POI placed on it. */
export function aimCandidates(
	positions: Record<string, LivePosition>,
	assets: AssetRow[],
	pois: PoiRow[] | undefined,
	hiddenAssetIds: ReadonlySet<string>,
): AimCandidate[] {
	const assetCandidates = assets.flatMap((asset): AimCandidate[] => {
		const position = positions[asset.id]
		if (!position || hiddenAssetIds.has(asset.id)) return []
		const { lat, lon } = position
		return [{ kind: 'asset', id: asset.id, name: asset.name, lat, lon }]
	})
	const places = (pois ?? []).flatMap((poi): AimCandidate[] => {
		const { lat, lon } = poi
		return lat == null || lon == null ? [] : [{ kind: 'poi', id: poi.id, name: poi.name, lat, lon }]
	})
	return [...assetCandidates, ...places]
}

/** The nearest Moyen or POI to the viseur, if it is close enough. */
export function snapTarget(
	candidates: readonly AimCandidate[],
	project: (candidate: AimCandidate) => ScreenPoint,
	crosshair: ScreenPoint,
	radius = AIM_SNAP_PX,
): AimCandidate | null {
	let best: AimCandidate | null = null
	let bestDistance = radius
	for (const candidate of candidates) {
		const { x, y } = project(candidate)
		const distance = Math.hypot(x - crosshair.x, y - crosshair.y)
		if (distance < bestDistance) {
			best = candidate
			bestDistance = distance
		}
	}
	return best
}

/** What « Ajouter ce point » adds: the Moyen or the POI snapped to, else the place aimed at. */
export function aimedPoint(
	snap: AimCandidate | null,
	at: { lat: number; lon: number },
): MeasurePoint {
	if (snap) return { kind: snap.kind, id: snap.id }
	return { kind: 'map', lat: at.lat, lon: at.lon }
}
