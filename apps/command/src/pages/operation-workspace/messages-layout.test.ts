import { describe, expect, it } from 'vitest'

import {
	DEFAULT_CONVERSATION_WIDTH_PX,
	MIN_CONVERSATION_WIDTH_PX,
	clampConversationWidthPx,
	loadConversationWidthPx,
	persistConversationWidthPx,
} from './messages-layout'

describe('clampConversationWidthPx', () => {
	it('leaves a desired width unchanged on a roomy window', () => {
		expect(clampConversationWidthPx(700, 1920)).toBe(700)
	})

	it('never goes below the conversation minimum, even on a narrow window', () => {
		expect(clampConversationWidthPx(200, 900)).toBe(MIN_CONVERSATION_WIDTH_PX)
	})

	it("never goes below the conversation minimum even when the window can't fit it plus the map floor", () => {
		// 280 (thread list) + 520 (conversation) + 300 (map) + 260 (chrome) = 1360;
		// a 1000px window can't satisfy all three, so the conversation's own floor wins.
		expect(clampConversationWidthPx(520, 1000)).toBe(MIN_CONVERSATION_WIDTH_PX)
	})

	it('caps a desired width so the map keeps its own 300px floor, room permitting', () => {
		// 1920 - 280 (thread list) - 300 (map floor) - 260 (chrome) = 1080
		expect(clampConversationWidthPx(5000, 1920)).toBe(1080)
	})
})

describe('loadConversationWidthPx / persistConversationWidthPx', () => {
	it('defaults to DEFAULT_CONVERSATION_WIDTH_PX when nothing is stored', () => {
		const storage = { getItem: () => null }
		expect(loadConversationWidthPx(storage)).toBe(DEFAULT_CONVERSATION_WIDTH_PX)
	})

	it('reads back a persisted width', () => {
		const store = new Map<string, string>()
		const storage = {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => store.set(key, value),
		}
		persistConversationWidthPx(storage, 800)
		expect(loadConversationWidthPx(storage)).toBe(800)
	})

	it('falls back to the default on a corrupted/foreign stored value', () => {
		const storage = { getItem: () => 'not-a-number' }
		expect(loadConversationWidthPx(storage)).toBe(DEFAULT_CONVERSATION_WIDTH_PX)
	})
})
