import type { AssetStatusCode } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type PositionAt,
	rankDestinations,
	rankDispatchCandidates,
} from './dispatch-choice-ranking'

const NOW = Date.parse('2026-12-25T12:00:00Z')
const fresh = (lat: number, lon: number): PositionAt => ({
	lat,
	lon,
	lastCapturedAt: new Date(NOW - 30_000).toISOString(),
})
const old = (lat: number, lon: number): PositionAt => ({
	lat,
	lon,
	lastCapturedAt: new Date(NOW - 15 * 60_000).toISOString(),
})

type Row = { id: string; name: string; code: AssetStatusCode | null }
const asset = (id: string, code: AssetStatusCode | null = 'available'): Row => ({
	id,
	name: id,
	code,
})

function rank(
	assets: Row[],
	positions: Record<string, PositionAt>,
	target: { lat: number; lon: number } | null = { lat: 48, lon: 2 },
) {
	return rankDispatchCandidates({
		assets,
		targetAssetId: 'target',
		target,
		positionOf: (id) => positions[id],
		statusCodeOf: (a) => a.code,
		now: NOW,
		locale: 'fr',
	}).map((c) => ({
		id: c.asset.id,
		setAside: c.setAside,
		km: c.distanceMeters && Math.round(c.distanceMeters / 1000),
	}))
}

describe('rankDispatchCandidates', () => {
	it('lists the other Moyens nearest to the one in Alerte first', () => {
		const result = rank([asset('target'), asset('far'), asset('near')], {
			target: fresh(48, 2),
			far: fresh(48.2, 2),
			near: fresh(48.05, 2),
		})
		expect(result).toEqual([
			{ id: 'near', setAside: null, km: 6 },
			{ id: 'far', setAside: null, km: 22 },
		])
	})

	it('puts an Indisponible, Hors service or silent Moyen last, with its reason', () => {
		const result = rank(
			[asset('silent'), asset('off', 'out_of_service'), asset('busy', 'unavailable'), asset('ok')],
			{ silent: old(48, 2), off: fresh(48, 2), busy: fresh(48.1, 2), ok: fresh(48.3, 2) },
		)
		expect(result.map((r) => [r.id, r.setAside])).toEqual([
			['ok', null],
			['off', 'outOfService'],
			['busy', 'unavailable'],
			['silent', 'noRecentPosition'],
		])
		expect(result.find((r) => r.id === 'silent')?.km).toBeNull()
	})

	it('keeps every Moyen, by name, when the one in Alerte has no position', () => {
		const result = rank(
			[asset('Charlie'), asset('alpha'), asset('Bravo')],
			{
				Charlie: fresh(48, 2),
				alpha: fresh(48.5, 2),
				Bravo: fresh(48.2, 2),
			},
			null,
		)
		expect(result.map((r) => [r.id, r.km])).toEqual([
			['alpha', null],
			['Bravo', null],
			['Charlie', null],
		])
	})
})

describe('rankDestinations', () => {
	const poi = (name: string, lat: number | null) => ({ name, lat, lon: lat === null ? null : 2 })
	const pointOf = (p: ReturnType<typeof poi>) =>
		p.lat !== null && p.lon !== null ? { lat: p.lat, lon: p.lon } : null

	it('lists the POIs nearest to the Moyen first, a POI without position last', () => {
		const ranked = rankDestinations(
			[poi('Loin', 48.3), poi('Sans lieu', null), poi('Près', 48.01)],
			{ lat: 48, lon: 2 },
			pointOf,
			'fr',
		)
		expect(ranked.map((d) => d.item.name)).toEqual(['Près', 'Loin', 'Sans lieu'])
		expect(ranked[2]?.distanceMeters).toBeNull()
	})

	it('falls back to the name order when the Moyen has no position', () => {
		const ranked = rankDestinations([poi('b', 48.3), poi('A', 48.01)], null, pointOf, 'fr')
		expect(ranked.map((d) => [d.item.name, d.distanceMeters])).toEqual([
			['A', null],
			['b', null],
		])
	})
})
