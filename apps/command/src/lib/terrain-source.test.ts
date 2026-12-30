import { describe, expect, it } from 'vitest'

import { MAPTERHORN_TILES_URL, terrainTilesUrl } from './terrain-source'

const INSTANCE_TILES = 'http://192.168.1.50:8084/data/relief/{z}/{x}/{y}.webp'

describe('terrainTilesUrl (FAUFIL_TERRAIN_URL)', () => {
	it('uses Mapterhorn when empty', () => {
		expect(terrainTilesUrl(undefined, undefined)).toBe(MAPTERHORN_TILES_URL)
		expect(terrainTilesUrl({ terrainUrl: '  ' }, '')).toBe(MAPTERHORN_TILES_URL)
	})

	it('turns 3D off with `off`', () => {
		expect(terrainTilesUrl({ terrainUrl: 'off' }, undefined)).toBeNull()
		expect(terrainTilesUrl(undefined, ' OFF ')).toBeNull()
	})

	it("keeps the instance's own address", () => {
		expect(terrainTilesUrl({ terrainUrl: ` ${INSTANCE_TILES} ` }, undefined)).toBe(INSTANCE_TILES)
	})

	it('prefers the container value over the build-time one', () => {
		expect(terrainTilesUrl({ terrainUrl: 'off' }, INSTANCE_TILES)).toBeNull()
		expect(terrainTilesUrl({ terrainUrl: '' }, INSTANCE_TILES)).toBe(INSTANCE_TILES)
	})
})
