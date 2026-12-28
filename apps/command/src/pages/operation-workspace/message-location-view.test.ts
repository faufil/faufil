import type { MessageLocation } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { locationOnlyPreview, mentionSegments, messageLocationState } from './message-location-view'

const POI: MessageLocation = {
	kind: 'poi',
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Citerne de Laval',
	icon: 'Droplets',
	lat: 44.6824,
	lon: 5.4513,
	positionAt: null,
}
const ASSET: MessageLocation = {
	kind: 'asset',
	id: '22222222-2222-4222-8222-222222222222',
	name: '4x4 Laval',
	icon: null,
	lat: 44.6791,
	lon: 5.4402,
	positionAt: '2026-12-28T14:01:00.000Z',
}
const POINT: MessageLocation = {
	kind: 'point',
	id: null,
	name: null,
	icon: null,
	lat: 44.6871,
	lon: 5.4602,
	positionAt: null,
}

describe('messageLocationState', () => {
	it('centres on a POI still where it was, without a marker', () => {
		const state = messageLocationState(POI, {
			pois: [{ id: POI.id as string, lat: 44.6824, lon: 5.4513 }],
		})
		expect(state).toEqual({
			coordinates: '44.68240, 5.45130',
			poiChange: null,
			focus: { lat: 44.6824, lon: 5.4513, marker: false },
		})
	})

	it('says a POI moved since, and marks the frozen spot', () => {
		const state = messageLocationState(POI, {
			pois: [{ id: POI.id as string, lat: 44.7, lon: 5.4513 }],
		})
		expect(state.poiChange).toBe('moved')
		expect(state.focus).toEqual({ lat: 44.6824, lon: 5.4513, marker: true })
	})

	it('says a POI deleted since, and marks the frozen spot', () => {
		const state = messageLocationState(POI, { pois: [] })
		expect(state.poiChange).toBe('deleted')
		expect(state.focus?.marker).toBe(true)
	})

	it('claims no change while the POIs are not loaded yet', () => {
		expect(messageLocationState(POI, { pois: undefined }).poiChange).toBeNull()
	})

	it('marks a point', () => {
		expect(messageLocationState(POINT, { pois: [] }).focus).toEqual({
			lat: 44.6871,
			lon: 5.4602,
			marker: true,
		})
	})

	it('cannot open a Moyen joined in Pause', () => {
		const paused = { ...ASSET, lat: null, lon: null, positionAt: null }
		expect(messageLocationState(paused, { pois: [] })).toEqual({
			coordinates: null,
			poiChange: null,
			focus: null,
		})
	})

	it('centres a Moyen on the position it had when joined, its own marker nearby', () => {
		expect(messageLocationState(ASSET, { pois: [] }).focus).toEqual({
			lat: 44.6791,
			lon: 5.4402,
			marker: false,
		})
	})
})

describe('mentionSegments', () => {
	const text = 'Faites le plein. @Drone de veille vous ouvre la piste.'
	const mention = { assetId: 'a', start: 17, length: 16 }

	it('cuts the text around each mention', () => {
		expect(mentionSegments(text, [mention])).toEqual([
			{ text: 'Faites le plein. ' },
			{ text: '@Drone de veille', assetId: 'a' },
			{ text: ' vous ouvre la piste.' },
		])
	})

	it('keeps the text whole without mentions', () => {
		expect(mentionSegments(text, [])).toEqual([{ text }])
	})

	it('drops a mention that no longer fits the text', () => {
		expect(mentionSegments('court', [mention])).toEqual([{ text: 'court' }])
	})

	it('orders mentions by position', () => {
		const segments = mentionSegments('@A et @B', [
			{ assetId: 'b', start: 6, length: 2 },
			{ assetId: 'a', start: 0, length: 2 },
		])
		expect(segments).toEqual([
			{ text: '@A', assetId: 'a' },
			{ text: ' et ' },
			{ text: '@B', assetId: 'b' },
		])
	})
})

describe('locationOnlyPreview', () => {
	const selfLabel = 'Ma position'

	it('names the place when the text is only its label', () => {
		const message = { text: 'Citerne de Laval (44.68240, 5.45130)', location: POI }
		expect(locationOnlyPreview(message, selfLabel)).toBe('Citerne de Laval')
	})

	it('gives the coordinates of a point', () => {
		expect(locationOnlyPreview({ text: '44.68710, 5.46020', location: POINT }, selfLabel)).toBe(
			'44.68710, 5.46020',
		)
	})

	it('reads « Ma position » in the app language', () => {
		const self = { ...POINT, kind: 'self' as const }
		expect(locationOnlyPreview({ text: 'Ma position', location: self }, 'My position')).toBe(
			'My position',
		)
	})

	it('is null when the message has its own text', () => {
		expect(locationOnlyPreview({ text: 'On y va', location: POI }, selfLabel)).toBeNull()
		expect(locationOnlyPreview({ text: 'On y va', location: null }, selfLabel)).toBeNull()
	})
})
