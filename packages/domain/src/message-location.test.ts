import { describe, expect, it } from 'vitest'

import { createMessageInputSchema } from './message'
import {
	isMessageLocationLabel,
	mentionsFitText,
	messageJournalContent,
	messageLocationInputSchema,
	messageLocationLabel,
	renameMentionedAsset,
} from './message-location'

const POI_ID = '00000000-0000-4000-8000-000000000001'
const ASSET_ID = '00000000-0000-4000-8000-000000000002'
const OTHER_ID = '00000000-0000-4000-8000-000000000003'
const OPERATION_ID = '00000000-0000-4000-8000-000000000004'

const poi = { kind: 'poi' as const, name: 'Citerne de Laval', lat: 44.6824, lon: 5.4513 }

describe('messageLocationLabel', () => {
	it('names a POI with its coordinates', () => {
		expect(messageLocationLabel(poi)).toBe('Citerne de Laval (44.68240, 5.45130)')
	})

	it('gives the coordinates alone for a point', () => {
		expect(messageLocationLabel({ kind: 'point', name: null, lat: 44.6824, lon: 5.4513 })).toBe(
			'44.68240, 5.45130',
		)
	})

	it('gives the name alone for a Moyen, never its position', () => {
		expect(messageLocationLabel({ kind: 'asset', name: 'VSAV 1', lat: 44.6824, lon: 5.4513 })).toBe(
			'VSAV 1',
		)
	})

	it('gives « Ma position » alone for the author’s own position', () => {
		const self = { kind: 'self' as const, name: null, lat: 44.6824, lon: 5.4513 }
		expect(messageLocationLabel(self)).toBe('Ma position')
		expect(isMessageLocationLabel('Ma position', self)).toBe(true)
	})

	it('tells whether a text is that label', () => {
		expect(isMessageLocationLabel('Citerne de Laval (44.68240, 5.45130)', poi)).toBe(true)
		expect(isMessageLocationLabel('Rendez-vous à la citerne', poi)).toBe(false)
		expect(isMessageLocationLabel('Citerne de Laval (44.68240, 5.45130)', null)).toBe(false)
	})
})

describe('messageLocationInputSchema', () => {
	it('takes a Moyen without a position, but not half of one', () => {
		const asset = { kind: 'asset', id: ASSET_ID, name: 'VSAV 1' }
		expect(messageLocationInputSchema.safeParse(asset).success).toBe(true)
		expect(messageLocationInputSchema.safeParse({ ...asset, lat: 44, lon: 5 }).success).toBe(false)
		expect(
			messageLocationInputSchema.safeParse({
				...asset,
				lat: 44,
				lon: 5,
				positionAt: '2026-12-28T10:00:00.000Z',
			}).success,
		).toBe(true)
	})

	it('takes « Ma position » with or without its position, but not half of one', () => {
		const self = { kind: 'self' }
		const placed = { ...self, lat: 44, lon: 5, positionAt: '2026-12-28T10:00:00.000Z' }
		expect(messageLocationInputSchema.safeParse(self).success).toBe(true)
		expect(messageLocationInputSchema.safeParse(placed).success).toBe(true)
		expect(messageLocationInputSchema.safeParse({ ...self, lat: 44, lon: 5 }).success).toBe(false)
	})

	it('refuses coordinates out of range', () => {
		expect(messageLocationInputSchema.safeParse({ kind: 'point', lat: 91, lon: 5 }).success).toBe(
			false,
		)
	})
})

describe('createMessageInputSchema with a place or mentions', () => {
	const base = { operationId: OPERATION_ID, targetType: 'operation' as const }

	it('makes the text optional with a place', () => {
		expect(createMessageInputSchema.safeParse({ ...base }).success).toBe(false)
		expect(
			createMessageInputSchema.safeParse({ ...base, location: { ...poi, id: POI_ID } }).success,
		).toBe(true)
	})

	it('refuses a mention out of the text or overlapping another', () => {
		const text = '@VSAV 1 et @VSAV 2'
		const ok = [
			{ assetId: ASSET_ID, start: 0, length: 7 },
			{ assetId: OTHER_ID, start: 11, length: 7 },
		]
		expect(createMessageInputSchema.safeParse({ ...base, text, mentions: ok }).success).toBe(true)
		const outside = [{ assetId: ASSET_ID, start: 11, length: 8 }]
		expect(createMessageInputSchema.safeParse({ ...base, text, mentions: outside }).success).toBe(
			false,
		)
		const overlap = [
			{ assetId: ASSET_ID, start: 0, length: 7 },
			{ assetId: OTHER_ID, start: 5, length: 4 },
		]
		expect(createMessageInputSchema.safeParse({ ...base, text, mentions: overlap }).success).toBe(
			false,
		)
	})

	it('refuses more than 20 mentions', () => {
		const text = 'x'.repeat(21)
		const mentions = Array.from({ length: 21 }, (_, start) => ({
			assetId: ASSET_ID,
			start,
			length: 1,
		}))
		expect(createMessageInputSchema.safeParse({ ...base, text, mentions }).success).toBe(false)
		expect(mentionsFitText(text, mentions)).toBe(true)
	})
})

describe('messageJournalContent', () => {
	it('adds the place name when the text does not say it', () => {
		expect(messageJournalContent('On se retrouve là', [], { name: 'Citerne' })).toBe(
			'On se retrouve là (Citerne)',
		)
		expect(messageJournalContent('Citerne (44.68240, 5.45130)', [], { name: 'Citerne' })).toBe(
			'Citerne (44.68240, 5.45130)',
		)
		expect(messageJournalContent('Ici', [{ mimeType: 'image/webp' }], { name: null })).toBe(
			'Ici (1 image)',
		)
	})
})

describe('renameMentionedAsset', () => {
	it('replaces the mentioned name and moves the mentions after it', () => {
		const text = '@Jean Dupont et @VSAV 1'
		const mentions = [
			{ assetId: OTHER_ID, start: 16, length: 7 },
			{ assetId: ASSET_ID, start: 0, length: 12 },
		]
		expect(renameMentionedAsset(text, mentions, ASSET_ID, 'Moyen temporaire 1')).toEqual({
			text: '@Moyen temporaire 1 et @VSAV 1',
			mentions: [
				{ assetId: ASSET_ID, start: 0, length: 19 },
				{ assetId: OTHER_ID, start: 23, length: 7 },
			],
		})
	})
})
