import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { areaProgress, areaRows } from '../map-measure/access-area-model'
import { type BetweenAsset, betweenSummary, drawnPairs } from '../map-measure/between-assets-model'
import type { AimCandidate } from '../map-measure/measure-aim'
import { measureSummary } from '../map-measure/measure-model'
import type { MeasureTab, MeasureView } from '../map-measure/measure-tab'
import type { AccessAreas } from '../map-measure/use-access-areas'
import type { BetweenAssets } from '../map-measure/use-between-assets'
import { PhoneMeasureSheet } from './phone-measure-sheet'
import type { SheetHeight } from './phone-sheet'

const i18n = createI18nInstance('fr')
const sheet = { sheetHeight: 'medium' as SheetHeight, setSheetHeight: vi.fn(), revealMap: vi.fn() }
vi.mock('../workspace-context', () => ({ useOperationWorkspace: () => ({ phoneSheet: sheet }) }))

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

// The map: its padded center is the middle of the part above the panel, here (195, 300) on screen.
// One pixel per 0.001°, from the center.
const CENTER = { lat: 44.73, lng: 5.38 }
const VISEUR = { x: 195, y: 300 }
function fakeMap(row: HTMLElement) {
	const container = document.createElement('div')
	row.append(container)
	const handlers = new Set<() => void>()
	const map = {
		getCenter: () => CENTER,
		project: (at: { lat: number; lng?: number; lon?: number } | [number, number]) => {
			const [lon, lat] = Array.isArray(at) ? at : [at.lng ?? at.lon ?? 0, at.lat]
			return { x: VISEUR.x + (lon - CENTER.lng) * 1000, y: VISEUR.y - (lat - CENTER.lat) * 1000 }
		},
		on: (_: string, handler: () => void) => handlers.add(handler),
		off: (_: string, handler: () => void) => handlers.delete(handler),
	}
	return { current: { getMap: () => map, getContainer: () => container } } as never
}

const binome: AimCandidate = { kind: 'asset', id: 'a', name: 'Binôme Laval', lat: 44.73, lon: 5.39 }
const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false },
	{ id: 'b', name: 'Drone de veille', lat: 44.705, lon: 5.4, stale: false },
]

function between(overrides: Partial<BetweenAssets> = {}): BetweenAssets {
	const toward = { target: { kind: 'all' }, pois: [{ id: 'p', name: 'Local' }] }
	return {
		...{ mode: 'crow', setMode: vi.fn(), assets, pairs: drawnPairs(assets) },
		nearest: betweenSummary('crow', assets, null).nearest,
		...{ hovered: null, tooMany: false, hoveredAssetId: null, matrix: null },
		...{ onHoverAsset: vi.fn(), onSelectAsset: vi.fn() },
		toward: { ...toward, setTarget: vi.fn(), setPointerOnList: vi.fn() },
		...overrides,
	} as unknown as BetweenAssets
}

let row: HTMLElement
beforeEach(() => {
	row = document.createElement('div')
	row.dataset.mapLayout = ''
	document.body.append(row)
	sheet.sheetHeight = 'medium'
	vi.clearAllMocks()
})
afterEach(() => row.remove())

function view(tab: MeasureTab, overrides: Partial<MeasureView> = {}): MeasureView {
	return {
		...{ available: true, active: true, mode: 'crow', setMode: vi.fn(), placed: [] },
		summary: measureSummary('crow', [], null),
		...{ toggle: vi.fn(), start: vi.fn(), close: vi.fn(), add: vi.fn(), pick: null },
		addMapPoint: vi.fn(),
		...{ removeLast: vi.fn(), clear: vi.fn(), tab, setTab: vi.fn(), between: between() },
		...{ phone: true, mapRef: fakeMap(row), aim: [] },
		...overrides,
	}
}

async function show(measure: MeasureView) {
	const result = render(
		<I18nextProvider i18n={i18n}>
			<PhoneMeasureSheet measure={measure} />
		</I18nextProvider>,
	)
	await act(async () => {})
	return result
}

describe('PhoneMeasureSheet, Distance', () => {
	it('adds the point at the middle of the visible map', async () => {
		const measure = view('distance')
		await show(measure)
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter ce point' }))
		expect(measure.add).toHaveBeenCalledWith({ kind: 'map', lat: CENTER.lat, lon: CENTER.lng })
	})

	it('snaps to a Moyen under 20 px of the viseur, and adds it by name', async () => {
		const measure = view('distance', { aim: [binome] })
		await show(measure)
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter Binôme Laval' }))
		expect(measure.add).toHaveBeenCalledWith({ kind: 'asset', id: 'a' })
	})

	it('only brings the panel back to medium from the high height, where the crosshair is hidden', async () => {
		sheet.sheetHeight = 'high'
		const measure = view('distance')
		await show(measure)
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter ce point' }))
		expect(sheet.revealMap).toHaveBeenCalled()
		expect(measure.add).not.toHaveBeenCalled()
	})

	it('takes the last point back with the arrow, and closes with the cross', async () => {
		const placed = [
			{ point: { kind: 'map', lat: 44.7, lon: 5.4 }, lat: 44.7, lon: 5.4, name: null },
		]
		const measure = view('distance', { placed } as Partial<MeasureView>)
		await show(measure)
		fireEvent.click(screen.getByRole('button', { name: 'Retirer le dernier point' }))
		expect(measure.removeLast).toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: 'Fermer la mesure' }))
		expect(measure.close).toHaveBeenCalled()
	})

	it('has touch targets of 44 px at least', async () => {
		await show(view('distance'))
		for (const id of ['phone-measure-close', 'phone-measure-tab-between', 'phone-measure-aim']) {
			expect(screen.getByTestId(id).className).toMatch(/\b(size-12|min-h-12|h-12)\b/)
		}
	})
})

describe('PhoneMeasureSheet, Entre moyens', () => {
	it('chooses the target from the « Vers » list', async () => {
		const value = between()
		await show(view('between', { between: value }))
		fireEvent.change(screen.getByTestId('map-measure-target'), { target: { value: 'poi:p' } })
		expect(value.toward.setTarget).toHaveBeenCalledWith({ kind: 'poi', id: 'p' })
	})

	it('makes a row of « Tous les moyens » the target', async () => {
		const value = between()
		await show(view('between', { between: value }))
		fireEvent.click(screen.getAllByTestId('map-measure-nearest')[1] as HTMLElement)
		expect(value.toward.setTarget).toHaveBeenCalledWith({ kind: 'asset', id: 'b' })
	})

	it('puts a row of the sorted list forward, then takes it back', async () => {
		const rows = assets.map((asset) => ({ asset, state: 'ok', value: 500, stale: false }))
		const toward = { ...between().toward, target: { kind: 'poi', id: 'p' }, rows, at: {} }
		const first = between({ toward } as unknown as Partial<BetweenAssets>)
		const { rerender } = await show(view('between', { between: first }))
		fireEvent.click(screen.getAllByTestId('map-measure-toward')[0] as HTMLElement)
		expect(first.onHoverAsset).toHaveBeenCalledWith('a')
		const forward = between({ toward, hoveredAssetId: 'a' } as unknown as Partial<BetweenAssets>)
		rerender(
			<I18nextProvider i18n={i18n}>
				<PhoneMeasureSheet measure={view('between', { between: forward })} />
			</I18nextProvider>,
		)
		fireEvent.click(screen.getAllByTestId('map-measure-toward')[0] as HTMLElement)
		expect(forward.onHoverAsset).toHaveBeenCalledWith(null)
	})

	it('copies the table, then says « Copié »', async () => {
		const writeText = vi.fn((_text: string) => Promise.resolve())
		Object.assign(navigator, { clipboard: { writeText } })
		await show(view('between'))
		await act(async () =>
			fireEvent.click(screen.getByRole('button', { name: 'Copier le tableau' })),
		)
		expect(writeText.mock.calls[0]?.[0]).toMatch(/^De ↓ vers → \(mètres\)\tBinôme Laval/)
		expect(screen.getByRole('button', { name: 'Copié' })).toBeTruthy()
	})

	it('aims a point on the map with the viseur', async () => {
		const toward = {
			...between().toward,
			target: { kind: 'point', at: null },
			waitingForClick: true,
		}
		const value = between({ toward } as unknown as Partial<BetweenAssets>)
		await show(view('between', { between: value }))
		fireEvent.click(screen.getByRole('button', { name: 'Viser ici' }))
		expect(value.toward.setTarget).toHaveBeenCalledWith({
			kind: 'point',
			at: { lat: CENTER.lat, lon: CENTER.lng },
		})
	})
})

const areaAssets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'pedestrian' },
	{ id: 'b', name: '4x4 Die', lat: 44.75, lon: 5.37, stale: false, profile: 'vehicle' },
	{ id: 'c', name: '4x4 Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'vehicle' },
	{ id: 'd', name: 'Drone de veille', lat: 44.705, lon: 5.4, stale: false, profile: 'aerial' },
]

function access(checked: string[], overrides: Partial<AccessAreas> = {}): AccessAreas {
	const rows = areaRows(areaAssets, new Set(checked), null)
	return {
		...{ minutes: [5, 15], pickMinutes: vi.fn(), rows, first: new Set(checked) },
		...{ progress: areaProgress(rows), toggle: vi.fn(), checkOnly: vi.fn(), allChecked: false },
		...{ checkAll: vi.fn(), uncheckAll: vi.fn(), follow: true, setFollow: vi.fn() },
		...{ result: null, fresh: true, contourId: null, onlyLargest: false },
		...{ rings: new Map(), hoveredAssetId: null, onHoverAsset: vi.fn(), now: Date.now() },
		...overrides,
	}
}

const names = () =>
	screen
		.getAllByTestId('map-measure-area-row')
		.map((row) => row.textContent?.split(/À pied|Véhicule|Pas/)[0])

describe('PhoneMeasureSheet, Zone d’accès', () => {
	it('opens on its tab, with the durations at a finger’s size', async () => {
		const value = access([])
		await show(view('access', { access: value }))
		expect(screen.getByTestId('phone-measure-tab-access').getAttribute('aria-selected')).toBe(
			'true',
		)
		const thirty = screen.getByTestId('map-measure-area-minutes-30')
		expect(thirty.getAttribute('aria-pressed')).toBe('false')
		expect(thirty.className).toMatch(/\bh-12\b/)
		fireEvent.click(thirty)
		expect(value.pickMinutes).toHaveBeenCalledWith(30)
	})

	it('switches to its tab from the others', async () => {
		const measure = view('distance', { access: access([]) })
		await show(measure)
		fireEvent.click(screen.getByTestId('phone-measure-tab-access'))
		expect(measure.setTab).toHaveBeenCalledWith('access')
	})

	it('ticks a box, and « Tout cocher » ticks them all', async () => {
		const value = access([])
		await show(view('access', { access: value }))
		fireEvent.click(screen.getByRole('checkbox', { name: /4x4 Die/ }))
		expect(value.toggle).toHaveBeenCalledWith('b')
		fireEvent.click(screen.getByRole('button', { name: 'Tout cocher' }))
		expect(value.checkAll).toHaveBeenCalled()
	})

	it('puts the Moyens ticked at opening at the top', async () => {
		await show(view('access', { access: access(['c']) }))
		expect(names()).toEqual(['4x4 Laval', 'Binôme Laval', '4x4 Die', 'Drone de veille'])
	})

	it('a drone: its box is off and it reads « Pas d’itinéraire »', async () => {
		await show(view('access', { access: access([]) }))
		const drone = screen.getByRole('checkbox', { name: /Drone de veille/ }) as HTMLInputElement
		expect(drone.disabled).toBe(true)
		expect(drone.closest('label')?.textContent).toContain("Pas d'itinéraire")
	})

	it('writes « Pente non comptée » only with a Moyen on foot ticked', async () => {
		const { unmount } = await show(view('access', { access: access(['b']) }))
		expect(screen.queryByText('Pente non comptée')).toBeNull()
		unmount()
		await show(view('access', { access: access(['a']) }))
		expect(screen.getByText('Pente non comptée')).toBeTruthy()
	})

	it('keeps « Suivre les moyens » under the list', async () => {
		const value = access([])
		await show(view('access', { access: value }))
		const follow = screen.getByTestId('map-measure-area-follow')
		expect(follow.closest('ul')).toBeNull()
		fireEvent.click(follow)
		expect(value.setFollow).toHaveBeenCalledWith(false)
	})
})
