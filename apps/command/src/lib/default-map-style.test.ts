import { describe, expect, it } from 'vitest'

import { defaultMapStyleId } from './default-map-style'
import { loadMapStyleId, persistMapStyleId } from './map-preferences'

const INSTANCE_STYLE_URL = 'https://box.local/tiles/styles/streets/style.json'

function createMemoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value)
		},
	}
}

// See default-map-style.ts's own comment.
describe('defaultMapStyleId', () => {
	it('is positron ("Sobre") without an instance style', () => {
		expect(defaultMapStyleId(undefined)).toBe('positron')
	})

	it('is streets ("Rues") when the instance serves its own style', () => {
		expect(defaultMapStyleId(INSTANCE_STYLE_URL)).toBe('streets')
	})
})

describe('loadMapStyleId on an instance with its own style', () => {
	it('opens on streets when nothing is stored', () => {
		expect(loadMapStyleId(createMemoryStorage(), INSTANCE_STYLE_URL)).toBe('streets')
	})

	it('keeps a style chosen by hand', () => {
		const storage = createMemoryStorage()
		persistMapStyleId(storage, 'positron')
		expect(loadMapStyleId(storage, INSTANCE_STYLE_URL)).toBe('positron')
	})
})
