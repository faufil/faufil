import { describe, expect, it } from 'vitest'

import { renameAssetInMessage } from './temporary-asset-message-rename'

const TEMP = 'temp'
const OTHER = 'other'
const place = {
	kind: 'asset' as const,
	id: TEMP,
	name: 'Jean Dupont',
	icon: null,
	lat: 44.6824,
	lon: 5.4513,
	positionAt: '2026-12-28T10:00:00.000Z',
}

describe('renameAssetInMessage', () => {
	it('renames the place and the label the Message took as its text', () => {
		expect(
			renameAssetInMessage(
				{ text: 'Jean Dupont', location: place, mentions: [] },
				TEMP,
				'Moyen temporaire 1',
			),
		).toEqual({
			text: 'Moyen temporaire 1',
			location: { ...place, name: 'Moyen temporaire 1' },
			mentions: [],
		})
	})

	it('keeps a text the author wrote and renames only the place', () => {
		const renamed = renameAssetInMessage(
			{ text: 'Il est ici', location: place, mentions: [] },
			TEMP,
			'Moyen temporaire 1',
		)
		expect(renamed.text).toBe('Il est ici')
		expect(renamed.location?.name).toBe('Moyen temporaire 1')
	})

	it('rewrites the mentions of the Moyen and moves the ones after them', () => {
		const renamed = renameAssetInMessage(
			{
				text: '@Jean Dupont rejoint @VSAV 1',
				location: null,
				mentions: [
					{ assetId: TEMP, start: 0, length: 12 },
					{ assetId: OTHER, start: 21, length: 7 },
				],
			},
			TEMP,
			'Moyen temporaire 1',
		)
		expect(renamed).toEqual({
			text: '@Moyen temporaire 1 rejoint @VSAV 1',
			location: null,
			mentions: [
				{ assetId: TEMP, start: 0, length: 19 },
				{ assetId: OTHER, start: 28, length: 7 },
			],
		})
	})
})
