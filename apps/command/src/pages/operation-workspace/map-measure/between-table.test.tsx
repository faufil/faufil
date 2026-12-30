import { primary, semanticDark, semanticLight } from '@faufil/design-tokens'
import { contrastRatio } from '@faufil/design-tokens'
import { MAP_MEASURE_MAX_ASSETS } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { BetweenAsset, BetweenMode, TravelMatrix } from './between-assets-model'
import { OpenTableButton } from './between-assets-parts'
import { TINT_CLASS, TINT_SHADES } from './between-table'
import { betweenTable } from './between-table-model'
import { MapMeasureControls } from './map-measure-panel'
import { measureSummary } from './measure-model'
import type { MeasureView } from './measure-tab'
import type { BetweenAssets } from './use-between-assets'
import { type BetweenTable, useBetweenTable } from './use-between-table'
import { BETWEEN_DEBOUNCE_MS, useBetweenTravelTimes } from './use-between-travel-times'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')

beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'pedestrian' },
	{ id: 'b', name: '4x4 Laval', lat: 44.705, lon: 5.4, stale: false, profile: 'vehicle' },
	{ id: 'd', name: 'Drone de veille', lat: 44.75, lon: 5.37, stale: false, profile: 'aerial' },
]
const trip = (minutes: number) => ({ durationSeconds: minutes * 60, distanceMeters: minutes * 500 })
const matrix: TravelMatrix = {
	assetIds: ['a', 'b', 'd'],
	rows: [
		{ status: 'ok', slopeIgnored: false, avoidIgnored: false, trips: [trip(0), trip(8), null] },
		{ status: 'ok', slopeIgnored: false, avoidIgnored: false, trips: [trip(9), trip(0), trip(40)] },
		{ status: 'no_profile' },
	],
}

function table(overrides: Partial<BetweenTable> = {}): BetweenTable {
	return {
		open: true,
		openTable: vi.fn(),
		close: vi.fn(),
		rows: betweenTable('travel', assets, matrix),
		mode: 'travel',
		setMode: vi.fn(),
		cell: null,
		setCell: vi.fn(),
		route: null,
		tooMany: false,
		assets,
		...overrides,
	}
}

function view(value: BetweenTable): MeasureView {
	return {
		...{ available: true, active: true, mode: 'crow', setMode: vi.fn(), placed: [] },
		...{ summary: measureSummary('crow', [], null), toggle: vi.fn(), start: vi.fn() },
		...{ close: vi.fn(), add: vi.fn(), pick: null, addMapPoint: vi.fn() },
		...{ removeLast: vi.fn(), clear: vi.fn() },
		...{ tab: 'between', setTab: vi.fn(), between: {} as BetweenAssets, table: value },
	}
}

function renderTable(value: BetweenTable, i18n = fr) {
	return render(
		<I18nextProvider i18n={i18n}>
			<MapMeasureControls measure={view(value)} />
		</I18nextProvider>,
	)
}

const cells = () => screen.getAllByTestId('map-measure-table-cell')

afterEach(() => vi.restoreAllMocks())

describe('« Ouvrir le tableau »', () => {
	it('opens from « Entre moyens »', () => {
		const onOpen = vi.fn()
		render(
			<I18nextProvider i18n={fr}>
				<OpenTableButton onOpen={onOpen} />
			</I18nextProvider>,
		)
		fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le tableau' }))
		expect(onOpen).toHaveBeenCalled()
	})

	it('replaces the panel with a real table, « De ↓ vers → »', () => {
		renderTable(table())
		expect(screen.queryByTestId('map-measure-panel')).toBeNull()
		expect(screen.getByRole('table')).toBeTruthy()
		expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
			'De ↓ vers →',
			'Binôme Laval',
			'4x4 Laval',
			'Drone de veille',
		])
		expect(screen.getAllByRole('rowheader')).toHaveLength(3)
	})

	it('tints the smallest values greenest', () => {
		renderTable(table())
		const [eight, noPath, nine, forty] = cells()
		expect(eight?.textContent).toBe('8 min')
		expect(eight?.className).toContain(TINT_CLASS[3])
		expect(nine?.className).toContain(TINT_CLASS[3])
		expect(forty?.className).not.toMatch(/bg-primary/)
		expect(noPath?.textContent).toMatch(/^–/)
		expect(noPath?.getAttribute('title')).toBe('Aucun chemin')
	})

	it('says « – » on a drone’s row in travel time', () => {
		renderTable(table())
		const droneRow = cells().slice(4)
		expect(droneRow.map((cell) => cell.textContent?.[0])).toEqual(['–', '–'])
	})

	it('reaches each case with Tab, and shows its trip on hover or focus', () => {
		const value = table()
		renderTable(value)
		const [first, second] = cells()
		expect(first?.tabIndex).toBe(0)
		fireEvent.mouseEnter(first as HTMLElement)
		expect(value.setCell).toHaveBeenLastCalledWith({ fromId: 'a', toId: 'b' })
		;(second as HTMLElement).focus()
		expect(value.setCell).toHaveBeenLastCalledWith({ fromId: 'a', toId: 'd' })
	})

	it('puts the hovered case’s row and column in bold', () => {
		renderTable(table({ cell: { fromId: 'b', toId: 'a' } }))
		const row = screen.getAllByRole('rowheader')[1]
		const column = screen.getAllByRole('columnheader')[1]
		expect(row?.className).toContain('font-semibold')
		expect(column?.className).toContain('font-semibold')
		expect(cells()[2]?.className).toContain('bg-foreground')
	})

	it('goes back to the panel with the cross', () => {
		const value = table()
		renderTable(value)
		fireEvent.click(screen.getByRole('button', { name: 'Revenir au panneau' }))
		expect(value.close).toHaveBeenCalled()
	})

	it.each([
		[
			'fr',
			fr,
			'De ↓ vers → (minutes)\tBinôme Laval\t4x4 Laval\tDrone de veille\nBinôme Laval\t\t8\t',
		],
		[
			'en',
			en,
			'From ↓ to → (minutes)\tBinôme Laval\t4x4 Laval\tDrone de veille\nBinôme Laval\t\t8\t',
		],
	])('copies the table as tab-separated text, in %s', async (_lang, i18n, start) => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
		renderTable(table(), i18n)
		await act(async () => {
			fireEvent.click(screen.getByTestId('map-measure-table-copy'))
		})
		expect(writeText.mock.calls[0]?.[0].startsWith(`${start}\n`)).toBe(true)
	})

	it('copies metres as the crow flies', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
		renderTable(table({ mode: 'crow', rows: betweenTable('crow', assets, null) }), en)
		await act(async () => {
			fireEvent.click(screen.getByTestId('map-measure-table-copy'))
		})
		expect(writeText.mock.calls[0]?.[0]).toMatch(
			/^From ↓ to → \(metres\)\t.*\nBinôme Laval\t\t556\t/,
		)
	})
})

describe('useBetweenTable', () => {
	const between = {
		...{ mode: 'travel', setMode: vi.fn(), assets, matrix, toward: { target: { kind: 'all' } } },
	} as unknown as BetweenAssets

	it('goes back to the panel on Escape', () => {
		const setOpen = vi.fn()
		const run = vi.fn()
		renderHook(() =>
			useBetweenTable({ open: true, shown: true, setOpen, between, menuOpen: false, run }),
		)
		fireEvent.keyDown(window, { key: 'Escape' })
		expect(setOpen).toHaveBeenCalledWith(false)
	})

	it('leaves Escape to an open context menu', () => {
		const setOpen = vi.fn()
		renderHook(() =>
			useBetweenTable({ open: true, shown: true, setOpen, between, menuOpen: true, run: vi.fn() }),
		)
		fireEvent.keyDown(window, { key: 'Escape' })
		expect(setOpen).not.toHaveBeenCalled()
	})
})

describe('beyond 100 Moyens', () => {
	const many: BetweenAsset[] = Array.from({ length: MAP_MEASURE_MAX_ASSETS + 1 }, (_, i) => ({
		...{ id: `m${i}`, name: `Moyen ${i}`, lat: 44 + i / 1000, lon: 5 },
		...{ stale: false, profile: 'pedestrian' as const },
	}))

	// The table wired to the real travel-time call, as `useBetweenAssets` does.
	function Harness({ runTimes, runRoute }: { runTimes: () => never; runRoute: () => never }) {
		const [mode, setMode] = useState<BetweenMode>('crow')
		const { matrix, tooMany } = useBetweenTravelTimes({
			...{ open: true, enabled: mode === 'travel', assets: many, run: runTimes },
		})
		const between = {
			...{ mode, setMode, assets: many, toward: { target: { kind: 'all' } } },
			...{ matrix: mode === 'travel' ? matrix : null, tooMany: mode === 'travel' && tooMany },
		} as unknown as BetweenAssets
		const value = useBetweenTable({
			...{ open: true, shown: true, setOpen: vi.fn(), between, menuOpen: false, run: runRoute },
		})
		return <MapMeasureControls measure={view(value)} />
	}

	it('says to filter in travel time, without « … » nor a call to the server', () => {
		vi.useFakeTimers()
		const runTimes = vi.fn(() => new Promise(() => {}))
		const runRoute = vi.fn(() => new Promise(() => {}))
		render(
			<I18nextProvider i18n={fr}>
				<Harness runTimes={runTimes as never} runRoute={runRoute as never} />
			</I18nextProvider>,
		)
		expect(cells().length).toBeGreaterThan(0)
		fireEvent.mouseEnter(cells()[0] as HTMLElement)
		fireEvent.click(screen.getByRole('button', { name: 'Temps de trajet' }))
		act(() => vi.advanceTimersByTime(BETWEEN_DEBOUNCE_MS + 1000))
		expect(screen.queryAllByTestId('map-measure-table-cell')).toHaveLength(0)
		expect(screen.getByTestId('map-measure-table').textContent).not.toContain('…')
		expect(screen.getByText(fr.t('workspace.map.measure.tooMany'))).toBeTruthy()
		expect(runTimes).not.toHaveBeenCalled()
		expect(runRoute).not.toHaveBeenCalled()
		vi.useRealTimers()
	})
})

describe('WCAG contrast of the cases', () => {
	it.each(Object.entries(TINT_SHADES).filter(([, shade]) => shade))(
		'step %s reads at 4.5:1 in light and dark',
		(step, shade) => {
			if (!shade) return
			const light = primary[shade.light as keyof typeof primary]
			const dark = primary[shade.dark as keyof typeof primary]
			expect(contrastRatio(semanticLight.popoverForeground, light)).toBeGreaterThanOrEqual(4.5)
			expect(contrastRatio(semanticDark.popoverForeground, dark)).toBeGreaterThanOrEqual(4.5)
			expect(TINT_CLASS[Number(step) as keyof typeof TINT_CLASS]).toBe(
				`bg-primary-${shade.light} dark:bg-primary-${shade.dark}`,
			)
		},
	)

	it('reads the hovered case at 4.5:1', () => {
		for (const theme of [semanticLight, semanticDark]) {
			expect(contrastRatio(theme.background, theme.foreground)).toBeGreaterThanOrEqual(4.5)
		}
	})
})
