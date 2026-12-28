import { hitSlopToReach, minTouchTarget } from './touch-target'

describe('touch target floor', () => {
	it('is 44 on iPhone and 48 on Android', () => {
		expect(minTouchTarget('ios')).toBe(44)
		expect(minTouchTarget('android')).toBe(48)
	})

	it('grows a 26 px pill segment to the floor, in height only', () => {
		expect(hitSlopToReach({ height: 26 }, 'ios')).toEqual({ top: 9, bottom: 9, left: 0, right: 0 })
		expect(hitSlopToReach({ height: 26 }, 'android')).toEqual({
			top: 11,
			bottom: 11,
			left: 0,
			right: 0,
		})
	})

	it('grows a small text action on every side', () => {
		expect(hitSlopToReach({ height: 16, width: 16 }, 'android')).toEqual({
			top: 16,
			bottom: 16,
			left: 16,
			right: 16,
		})
	})

	it('leaves a control already at the floor alone', () => {
		expect(hitSlopToReach({ height: 48, width: 60 }, 'android')).toEqual({
			top: 0,
			bottom: 0,
			left: 0,
			right: 0,
		})
	})
})
