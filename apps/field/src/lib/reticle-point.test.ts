import { reticlePoint } from './reticle-point'

describe('reticlePoint', () => {
	it('centres the reticle in the strip of map left between the top controls and the sheet', () => {
		expect(reticlePoint({ width: 390, height: 800, visibleTop: 160, sheetHeight: 300 })).toEqual({
			x: 195,
			y: 330,
		})
	})

	it('is the map centre when nothing covers it', () => {
		expect(reticlePoint({ width: 390, height: 800, visibleTop: 0, sheetHeight: 0 })).toEqual({
			x: 195,
			y: 400,
		})
	})

	it('stays on screen when the sheet covers everything under the top controls', () => {
		const point = reticlePoint({ width: 390, height: 800, visibleTop: 160, sheetHeight: 700 })
		expect(point.y).toBe(100)
	})
})
