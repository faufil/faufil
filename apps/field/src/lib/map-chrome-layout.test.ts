import {
	type MapChromeInput,
	mapChromeRects,
	mapControlsTop,
	overlappingPairs,
	sosButtonFrame,
} from './map-chrome-layout'

// Planche 27: 360 × 640, five tabs, a Sortie en solo card and a status banner under the
// map. Tab bar 56, solo card 72, banner 52 → 460 px of map. Navigation card + mission
// card above the map: about 140 px.
const SMALL: MapChromeInput = {
	width: 360,
	mapHeight: 640 - 56 - 72 - 52,
	safeTop: 24,
	cardsHeight: 140,
	sosEnabled: true,
	soloStartWidth: null,
}

describe('map chrome layout', () => {
	it('keeps the SOS in the same place whatever the map shows', () => {
		const states: MapChromeInput[] = [
			// Sans destination.
			{ ...SMALL, cardsHeight: 0, mapHeight: 640 - 56, soloStartWidth: 160 },
			// Avec destination.
			{ ...SMALL, cardsHeight: 60, mapHeight: 640 - 56, soloStartWidth: 160 },
			// En navigation.
			{ ...SMALL, cardsHeight: 140, mapHeight: 640 - 56 },
			// Avec bandeau.
			{ ...SMALL, cardsHeight: 60, mapHeight: 640 - 56 - 52 },
			// En Sortie en solo.
			{ ...SMALL, cardsHeight: 60, mapHeight: 640 - 56 - 72 },
		]
		const frames = states.map((state) => mapChromeRects(state).sos)
		for (const frame of frames) expect(frame).toEqual(sosButtonFrame(24, 360))
	})

	it('puts nothing over the SOS or over another control on a 360 × 640 screen', () => {
		expect(overlappingPairs(mapChromeRects(SMALL))).toEqual([])
		expect(
			overlappingPairs(mapChromeRects({ ...SMALL, cardsHeight: 0, soloStartWidth: 160 })),
		).toEqual([])
	})

	it('keeps the SOS below the status bar and the notch', () => {
		for (const safeTop of [0, 24, 47, 59]) {
			expect(sosButtonFrame(safeTop, 390).y).toBeGreaterThanOrEqual(safeTop)
		}
	})

	it('gives the whole row to the Operation name when the SOS is off', () => {
		const withSos = mapChromeRects(SMALL).operationName
		const withoutSos = mapChromeRects({ ...SMALL, sosEnabled: false }).operationName
		expect(withoutSos.width).toBe(360 - 24)
		expect(withSos.width).toBeLessThan(withoutSos.width)
		expect(mapChromeRects({ ...SMALL, sosEnabled: false }).sos).toBeUndefined()
	})

	it('matches the maquette on a 390 px screen with a 40 px status bar', () => {
		const rects = mapChromeRects({ ...SMALL, width: 390, safeTop: 40, cardsHeight: 0 })
		expect(rects.sos).toEqual({ x: 390 - 12 - 76, y: 46, width: 76, height: 52 })
		expect(rects.mapDisplay.y).toBe(106)
		expect(rects.search.y).toBe(162)
		expect(mapControlsTop(40, 60)).toBe(178)
	})
})
