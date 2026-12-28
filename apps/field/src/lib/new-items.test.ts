import { createNewItemTracker } from './new-items'

describe('createNewItemTracker', () => {
	it('seeds the baseline on the first call — nothing is reported as new, even with existing history', () => {
		const tracker = createNewItemTracker<{ id: string }>()

		const result = tracker.diff([{ id: 'a' }, { id: 'b' }])

		expect(result).toEqual([])
	})

	it('reports items appearing after the baseline as new', () => {
		const tracker = createNewItemTracker<{ id: string }>()
		tracker.diff([{ id: 'a' }])

		const result = tracker.diff([{ id: 'a' }, { id: 'b' }])

		expect(result).toEqual([{ id: 'b' }])
	})

	it('never reports the same id twice across multiple later polls', () => {
		const tracker = createNewItemTracker<{ id: string }>()
		tracker.diff([{ id: 'a' }])
		tracker.diff([{ id: 'a' }, { id: 'b' }])

		const result = tracker.diff([{ id: 'a' }, { id: 'b' }])

		expect(result).toEqual([])
	})

	it('reports nothing new when a later poll returns fewer items (e.g. one ended/removed)', () => {
		const tracker = createNewItemTracker<{ id: string }>()
		tracker.diff([{ id: 'a' }, { id: 'b' }])

		const result = tracker.diff([{ id: 'a' }])

		expect(result).toEqual([])
	})

	it('reports multiple genuinely new items from the same poll, in their original order', () => {
		const tracker = createNewItemTracker<{ id: string }>()
		tracker.diff([{ id: 'a' }])

		const result = tracker.diff([{ id: 'a' }, { id: 'b' }, { id: 'c' }])

		expect(result).toEqual([{ id: 'b' }, { id: 'c' }])
	})
})
