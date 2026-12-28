import type { MessageLocation } from '@faufil/domain'

import {
	type KnownPoi,
	messageLocationFromInput,
	resolveMessagePlace,
	splitMentions,
} from './message-place'

const POI_ID = '11111111-1111-4111-8111-111111111111'
const ASSET_ID = '22222222-2222-4222-8222-222222222222'
const HERE = { lat: 44.68, lon: 5.45 }
const NO_POIS = new Map<string, KnownPoi>()

function location(overrides: Partial<MessageLocation>): MessageLocation {
	return {
		kind: 'point',
		id: null,
		name: null,
		icon: null,
		lat: 44.6871,
		lon: 5.4602,
		positionAt: null,
		...overrides,
	}
}

const citerne = location({ kind: 'poi', id: POI_ID, name: 'Citerne de Laval', icon: 'Droplets' })
const knownCiterne = new Map([[POI_ID, { id: POI_ID, lat: 44.6871, lon: 5.4602, poiTypeId: 't1' }]])

describe('resolveMessagePlace', () => {
	it('gives a known POI its name, its distance, and opens its own sheet', () => {
		const view = resolveMessagePlace(citerne, 'm1', HERE, knownCiterne)
		expect(view.title).toBe('Citerne de Laval')
		expect(view.poiTypeId).toBe('t1')
		expect(view.detail).toEqual({ type: 'distance', meters: expect.any(Number) })
		expect(view.request).toMatchObject({ poiId: POI_ID, marker: null, sheet: null })
	})

	it('shows the coordinates in place of the distance without a reading', () => {
		const view = resolveMessagePlace(citerne, 'm1', null, knownCiterne)
		expect(view.detail).toEqual({ type: 'coordinates', text: '44.68710, 5.46020' })
	})

	it('marks the message’s coordinates when the POI has moved since', () => {
		const moved = new Map([[POI_ID, { id: POI_ID, lat: 44.7, lon: 5.5, poiTypeId: 't1' }]])
		const view = resolveMessagePlace(citerne, 'm1', HERE, moved)
		expect(view.request).toMatchObject({
			poiId: POI_ID,
			located: { lat: 44.7, lon: 5.5 },
			marker: { lat: 44.6871, lon: 5.4602 },
		})
	})

	it('opens its own sheet for a POI deleted since, at the message’s coordinates', () => {
		const view = resolveMessagePlace(citerne, 'm1', HERE, NO_POIS)
		expect(view.request).toMatchObject({
			poiId: null,
			marker: { lat: 44.6871, lon: 5.4602 },
			sheet: { title: 'Citerne de Laval', icon: 'Droplets', kind: 'poi' },
		})
	})

	it('titles a point with its coordinates and adds nothing without a reading', () => {
		const view = resolveMessagePlace(location({}), 'm1', null, NO_POIS)
		expect(view.title).toBe('44.68710, 5.46020')
		expect(view.detail).toBeNull()
		expect(view.request?.sheet).toMatchObject({ title: '44.68710, 5.46020', kind: 'point' })
	})

	it('dates « Ma position » with the author’s reading', () => {
		const at = '2026-12-28T14:03:00.000Z'
		const view = resolveMessagePlace(
			location({ kind: 'self', positionAt: at }),
			'm1',
			HERE,
			NO_POIS,
		)
		expect(view.title).toBe('44.68710, 5.46020')
		expect(view.detail).toEqual({ type: 'authorAt', at: new Date(at) })
		expect(view.request).not.toBeNull()
	})

	it('says « en Pause » for « Ma position » without coordinates, and opens nothing', () => {
		const view = resolveMessagePlace(
			location({ kind: 'self', lat: null, lon: null }),
			'm1',
			HERE,
			NO_POIS,
		)
		expect(view).toMatchObject({ title: null, detail: { type: 'paused' }, request: null })
	})

	it('opens a Moyen at its position when the message was written, never its current one', () => {
		const drone = location({ kind: 'asset', id: ASSET_ID, name: 'Drone de veille' })
		const view = resolveMessagePlace(drone, 'm1', HERE, NO_POIS)
		expect(view.title).toBe('Drone de veille')
		expect(view.request).toMatchObject({ located: { lat: 44.6871, lon: 5.4602 }, poiId: null })
	})

	it('opens nothing for a Moyen without coordinates', () => {
		const drone = location({ kind: 'asset', id: ASSET_ID, name: 'Drone', lat: null, lon: null })
		const view = resolveMessagePlace(drone, 'm1', HERE, NO_POIS)
		expect(view).toMatchObject({ title: 'Drone', detail: { type: 'noPosition' }, request: null })
	})
})

describe('messageLocationFromInput', () => {
	it('reads a queued POI as the server would return it', () => {
		const input = { kind: 'poi' as const, id: POI_ID, name: 'Citerne', lat: 44.6, lon: 5.4 }
		expect(messageLocationFromInput(input)).toEqual({
			kind: 'poi',
			id: POI_ID,
			name: 'Citerne',
			icon: null,
			lat: 44.6,
			lon: 5.4,
			positionAt: null,
		})
	})

	it('keeps « Ma position » without coordinates when queued in Pause', () => {
		expect(messageLocationFromInput({ kind: 'self' })).toMatchObject({ lat: null, lon: null })
	})
})

describe('splitMentions', () => {
	const text = 'Faites le plein ici. @Drone de veille vous ouvre la piste.'

	it('cuts the text at each mention', () => {
		expect(splitMentions(text, [{ assetId: ASSET_ID, start: 21, length: 16 }])).toEqual([
			{ text: 'Faites le plein ici. ', assetId: null },
			{ text: '@Drone de veille', assetId: ASSET_ID },
			{ text: ' vous ouvre la piste.', assetId: null },
		])
	})

	it('keeps the text whole without mentions', () => {
		expect(splitMentions('RAS')).toEqual([{ text: 'RAS', assetId: null }])
	})

	it('ignores a mention past the end of the text or over another', () => {
		const mentions = [
			{ assetId: ASSET_ID, start: 0, length: 6 },
			{ assetId: ASSET_ID, start: 3, length: 4 },
			{ assetId: ASSET_ID, start: 50, length: 40 },
		]
		expect(splitMentions(text, mentions).map((s) => s.assetId)).toEqual([ASSET_ID, null])
	})
})
