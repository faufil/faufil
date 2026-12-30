import { cancelPointPick, finishPointPick, startPointPick, takePickedPoint } from './map-point-pick'

const POINT = { lat: 44.6912, lon: 5.4431 }

afterEach(() => {
	cancelPointPick()
	takePickedPoint()
})

describe('map point pick', () => {
	it('hands the chosen point to Messages once', () => {
		startPointPick()
		finishPointPick(POINT)
		expect(takePickedPoint()).toEqual(POINT)
		expect(takePickedPoint()).toBeNull()
	})

	it('joins nothing once cancelled', () => {
		startPointPick()
		cancelPointPick()
		finishPointPick(POINT)
		expect(takePickedPoint()).toBeNull()
	})

	it('ignores a point nobody asked for', () => {
		finishPointPick(POINT)
		expect(takePickedPoint()).toBeNull()
	})

	it('keeps a chosen point when the Map is left afterwards', () => {
		startPointPick()
		finishPointPick(POINT)
		cancelPointPick() // The Map's blur, as it hands back to Messages
		expect(takePickedPoint()).toEqual(POINT)
	})
})
