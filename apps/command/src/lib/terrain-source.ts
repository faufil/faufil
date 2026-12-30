import { type RuntimeConfig, nonEmpty, runtime } from './runtime-config'

// Where the 3D view's relief comes from. FAUFIL_TERRAIN_URL (VITE_TERRAIN_URL in
// `pnpm dev`): empty, Mapterhorn; `off`, no 3D at all; else the instance's own tiles
// (terrarium, 512 px), which an off-grid box serves from Mapterhorn's data.
export const MAPTERHORN_TILES_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'

export function terrainTilesUrl(
	config: RuntimeConfig | undefined,
	buildTime: string | undefined,
): string | null {
	const value = nonEmpty(config?.terrainUrl) ?? nonEmpty(buildTime)
	if (!value) return MAPTERHORN_TILES_URL
	return value.toLowerCase() === 'off' ? null : value
}

// `null`: the instance turned 3D off, so the « 3D » box is gone.
export const INSTANCE_TERRAIN_TILES_URL = terrainTilesUrl(runtime, import.meta.env.VITE_TERRAIN_URL)
