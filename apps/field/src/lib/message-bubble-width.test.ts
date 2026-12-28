import { computeMaxBubbleWidth } from './message-bubble-width'

// Replaces MessageBubbleGroup's `maxWidth: '78%'`, which Yoga resolved
// against the bubble's direct parent (an unstyled, auto-width wrapper), never
// against the screen — see the function's own comment for why. A points value
// only needs the screen width, so it's covered here as a pure function rather
// than through a render test.
describe('computeMaxBubbleWidth', () => {
	it('is 78% of a narrow screen width, with no avatar gutter to reserve', () => {
		// 320 * 0.78 = 249.6
		expect(computeMaxBubbleWidth(320, false)).toBe(250)
	})

	it('is 78% of a wide screen width, with no avatar gutter to reserve', () => {
		// The mockup's own 412px reference. 412 * 0.78 = 321.36
		expect(computeMaxBubbleWidth(412, false)).toBe(321)
	})

	it('reserves the avatar gutter (30px) and its row gap (8px) on a narrow screen', () => {
		// round(320 * 0.78) - 38 = 250 - 38
		expect(computeMaxBubbleWidth(320, true)).toBe(212)
	})

	it('reserves the avatar gutter (30px) and its row gap (8px) on a wide screen', () => {
		// round(412 * 0.78) - 38 = 321 - 38 — close to the mockup's own ~288px.
		expect(computeMaxBubbleWidth(412, true)).toBe(283)
	})
})
