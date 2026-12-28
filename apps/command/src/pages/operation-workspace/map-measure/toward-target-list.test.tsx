import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { BetweenAsset } from './between-assets-model'
import type { MeasureLookup } from './measure-model'
import { TargetSelect, TowardList } from './toward-target-list'
import { type TowardRow, towardRows } from './toward-target-model'
import type { BetweenAssets } from './use-between-assets'
import { type TowardTarget, useTowardTarget } from './use-toward-target'

const i18n = createI18nInstance('fr')

// The « Vers » state of the « Entre moyens » tab.
function towardAll(overrides: Partial<TowardTarget> = {}): TowardTarget {
	return {
		target: { kind: 'all' },
		setTarget: vi.fn(),
		pois: [],
		at: null,
		waitingForClick: false,
		loading: false,
		rows: [],
		more: false,
		showMore: vi.fn(),
		placePoint: vi.fn(),
		setPointerOnList: vi.fn(),
		...overrides,
	}
}

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const assets: BetweenAsset[] = [
	{ id: 'a', name: '4x4 Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'vehicle' },
	{ id: 'b', name: 'Drone de veille', lat: 44.705, lon: 5.4, stale: false, profile: 'aerial' },
	{ id: 'c', name: 'Guet Justin', lat: 44.75, lon: 5.37, stale: false, profile: 'pedestrian' },
]
const fire = { lat: 44.7, lon: 5.41 }

const rows: TowardRow[] = towardRows({
	mode: 'travel',
	assets,
	at: fire,
	entries: [
		{ assetId: 'b', status: 'no_profile' },
		{
			assetId: 'c',
			status: 'ok',
			trip: null,
			geometry: null,
			slopeIgnored: true,
			avoidIgnored: false,
		},
		{
			...{ assetId: 'a', status: 'ok', geometry: null, slopeIgnored: false, avoidIgnored: false },
			trip: { durationSeconds: 720, distanceMeters: 4000 },
		},
	],
})

function between(toward = towardAll(), overrides: Partial<BetweenAssets> = {}) {
	return {
		...{ mode: 'travel', assets, hoveredAssetId: null, onHoverAsset: vi.fn() },
		...{ onSelectAsset: vi.fn(), toward, ...overrides },
	} as unknown as BetweenAssets
}

function renderList(value: BetweenAssets) {
	return render(
		<I18nextProvider i18n={i18n}>
			<TargetSelect between={value} />
			<TowardList between={value} now={Date.now()} />
		</I18nextProvider>,
	)
}

describe('« Vers »', () => {
	it('offers a point on the map, the POI and the Moyens', () => {
		const toward = towardAll({ pois: [{ id: 'p', name: 'Fumée, bois de Laval', lat: 1, lon: 2 }] })
		renderList(between(toward))
		const options = screen.getAllByRole('option').map((option) => option.textContent)
		expect(options).toEqual([
			'Tous les moyens',
			'Point sur la carte',
			'Fumée, bois de Laval',
			'4x4 Laval',
			'Drone de veille',
			'Guet Justin',
		])
		fireEvent.change(screen.getByTestId('map-measure-target'), { target: { value: 'poi:p' } })
		expect(toward.setTarget).toHaveBeenCalledWith({ kind: 'poi', id: 'p' })
	})

	it('waits for the click of « Point sur la carte »', () => {
		renderList(between(towardAll({ target: { kind: 'point', at: null }, waitingForClick: true })))
		expect(screen.getByText('Cliquer sur la carte pour placer le point.')).toBeTruthy()
	})
})

describe('toward a target', () => {
	const toward = () => towardAll({ target: { kind: 'poi', id: 'p' }, at: fire, rows, more: true })

	it('lists the fastest first, no path and the drone last', () => {
		renderList(between(toward()))
		const shown = screen.getAllByTestId('map-measure-toward').map((row) => row.textContent)
		expect(shown).toEqual([
			'4x4 Laval12 min',
			'Guet JustinAucun chemin',
			"Drone de veille966 m à vol d'oiseau",
		])
		expect(screen.getByText("Le plus rapide d'abord")).toBeTruthy()
	})

	it('selects the Moyen clicked, and shows its route on hover', () => {
		const value = between(toward())
		renderList(value)
		const [first] = screen.getAllByTestId('map-measure-toward')
		fireEvent.mouseEnter(first as HTMLElement)
		expect(value.onHoverAsset).toHaveBeenCalledWith('a')
		fireEvent.click(first as HTMLElement)
		expect(value.onSelectAsset).toHaveBeenCalledWith('a')
	})

	it('holds the order while the pointer is on the list', () => {
		const value = between(toward())
		renderList(value)
		const list = screen.getByRole('list')
		fireEvent.mouseEnter(list)
		expect(value.toward.setPointerOnList).toHaveBeenLastCalledWith(true)
		fireEvent.mouseLeave(list)
		expect(value.toward.setPointerOnList).toHaveBeenLastCalledWith(false)
	})

	it('asks for another Moyen when the list is empty', () => {
		renderList(between(towardAll({ target: { kind: 'poi', id: 'p' }, at: fire })))
		expect(screen.getByText('Placer un autre moyen sur la carte.')).toBeTruthy()
	})

	it('adds the next 20 on demand', () => {
		const value = between(toward())
		renderList(value)
		fireEvent.click(screen.getByRole('button', { name: 'Voir les suivants' }))
		expect(value.toward.showMore).toHaveBeenCalled()
	})
})

describe('useTowardTarget', () => {
	const run = vi.fn()
	const lookup = (pois: string[]): MeasureLookup => ({
		asset: (id) => assets.find((asset) => asset.id === id),
		poi: (id) => (pois.includes(id) ? { ...fire, name: id } : undefined),
	})
	type Props = { lookup: MeasureLookup }
	const hook = () =>
		renderHook(
			(props: Props) =>
				useTowardTarget({
					...{ open: true, visible: true, mode: 'crow', assets, pois: [] },
					...{ lookup: props.lookup, run },
				}),
			{ initialProps: { lookup: lookup(['p']) } },
		)

	it('goes back to every Moyen when the POI aimed at is deleted or archived', () => {
		const { result, rerender } = hook()
		act(() => result.current.setTarget({ kind: 'poi', id: 'p' }))
		expect(result.current.rows).toHaveLength(3)
		rerender({ lookup: lookup([]) })
		expect(result.current.target).toEqual({ kind: 'all' })
	})

	it('goes back to every Moyen when the Moyen aimed at is hidden by a filter', () => {
		const { result, rerender } = renderHook(
			(props: { shown: BetweenAsset[] }) =>
				useTowardTarget({
					...{ open: true, visible: true, mode: 'crow', assets: props.shown, pois: [] },
					...{ lookup: lookup([]), run },
				}),
			{ initialProps: { shown: assets } },
		)
		act(() => result.current.setTarget({ kind: 'asset', id: 'a' }))
		rerender({ shown: assets.slice(1) })
		expect(result.current.target).toEqual({ kind: 'all' })
	})

	it('leaves the Moyen aimed at out of the list', () => {
		const { result } = hook()
		act(() => result.current.setTarget({ kind: 'asset', id: 'a' }))
		expect(result.current.rows.map((row) => row.asset.id)).toEqual(['b', 'c'])
	})

	it('moves the point at each click', () => {
		const { result } = hook()
		act(() => result.current.setTarget({ kind: 'point', at: null }))
		expect(result.current.waitingForClick).toBe(true)
		act(() => result.current.placePoint({ lat: 44.7, lon: 5.4 }))
		act(() => result.current.placePoint(fire))
		expect(result.current.at).toEqual(fire)
		expect(result.current.rows[0]?.asset.id).toBe('a')
	})
})
