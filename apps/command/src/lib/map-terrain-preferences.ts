import { type TerrainExaggeration, isTerrainExaggeration } from './map-terrain'

// Kept on the device, 3D off and ×1 by default.
const TERRAIN_ENABLED_KEY = 'faufil-map-terrain'
const TERRAIN_EXAGGERATION_KEY = 'faufil-map-terrain-exaggeration'

export function loadTerrainEnabled(storage: Pick<Storage, 'getItem'>): boolean {
	return storage.getItem(TERRAIN_ENABLED_KEY) === 'true'
}

export function persistTerrainEnabled(storage: Pick<Storage, 'setItem'>, value: boolean): void {
	storage.setItem(TERRAIN_ENABLED_KEY, String(value))
}

export function loadTerrainExaggeration(storage: Pick<Storage, 'getItem'>): TerrainExaggeration {
	const parsed = Number(storage.getItem(TERRAIN_EXAGGERATION_KEY))
	return isTerrainExaggeration(parsed) ? parsed : 1
}

export function persistTerrainExaggeration(
	storage: Pick<Storage, 'setItem'>,
	value: TerrainExaggeration,
): void {
	storage.setItem(TERRAIN_EXAGGERATION_KEY, String(value))
}
