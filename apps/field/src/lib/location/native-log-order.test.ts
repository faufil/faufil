import { NATIVE_LOG_MAX_DAYS, toChronological } from './native-log-order'

describe('toChronological', () => {
	// The native read is newest-first (ORDER_DESC), the opposite of every downstream reader
	// (buildNativeLogTail's tail-of-file logic, a human reading an export).
	it('reverses a newest-first native log into chronological (oldest-first) order', () => {
		expect(toChronological('entry-3-newest\nentry-2\nentry-1-oldest')).toBe(
			'entry-1-oldest\nentry-2\nentry-3-newest',
		)
	})

	it('returns an empty log unchanged', () => {
		expect(toChronological('')).toBe('')
	})
})

describe('NATIVE_LOG_MAX_DAYS', () => {
	it('bounds native log retention to one day', () => {
		expect(NATIVE_LOG_MAX_DAYS).toBe(1)
	})
})
