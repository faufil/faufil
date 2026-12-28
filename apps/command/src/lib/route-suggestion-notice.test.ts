import { describe, expect, it } from 'vitest'

import {
	acknowledgeRouteSuggestionNotice,
	isRouteSuggestionNoticeAcknowledged,
} from './route-suggestion-notice'

function createMemoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value)
		},
	}
}

describe('route-suggestion-notice persistence', () => {
	it('is not acknowledged when nothing has been stored yet', () => {
		expect(isRouteSuggestionNoticeAcknowledged(createMemoryStorage())).toBe(false)
	})

	it('is acknowledged once acknowledgeRouteSuggestionNotice has written to storage', () => {
		const storage = createMemoryStorage()
		acknowledgeRouteSuggestionNotice(storage)
		expect(isRouteSuggestionNoticeAcknowledged(storage)).toBe(true)
	})

	it('stays acknowledged across separate reads (simulates surviving a reload)', () => {
		const storage = createMemoryStorage()
		acknowledgeRouteSuggestionNotice(storage)
		expect(isRouteSuggestionNoticeAcknowledged(storage)).toBe(true)
		expect(isRouteSuggestionNoticeAcknowledged(storage)).toBe(true)
	})

	it('does not treat an unrelated stored value as acknowledgement', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-route-suggestion-notice-acknowledged', 'yes')
		expect(isRouteSuggestionNoticeAcknowledged(storage)).toBe(false)
	})
})
