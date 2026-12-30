import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MapBackgroundMenu } from '../map-background-menu'
import { placeInView } from '../use-menu-in-view'
import type { MeasureEntries } from './measure-entries'
import { MeasureMenuItems } from './measure-menu-items'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const wrap = (node: ReactNode) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)

function entries(overrides: Partial<MeasureEntries> = {}): MeasureEntries {
	return {
		...{ available: true, measureFrom: vi.fn(), nearestTo: vi.fn(), accessOf: vi.fn() },
		...{ betweenAmong: vi.fn(), hasArea: (id: string) => id !== 'drone', ...overrides },
	}
}

const FROM = 'Mesurer depuis ici'
const NEAREST = 'Voir qui est le plus proche'
const ACCESS = 'Voir la zone d’accès'

describe('MeasureMenuItems', () => {
	it('on a Moyen: measure from it, who is nearest to it, its access zone at 15 min', () => {
		const value = entries()
		const onClose = vi.fn()
		wrap(<MeasureMenuItems entries={value} from={{ kind: 'asset', id: 'a' }} onClose={onClose} />)
		fireEvent.click(screen.getByRole('button', { name: FROM }))
		expect(value.measureFrom).toHaveBeenCalledWith({ kind: 'asset', id: 'a' })
		fireEvent.click(screen.getByRole('button', { name: NEAREST }))
		expect(value.nearestTo).toHaveBeenCalledWith({ kind: 'asset', id: 'a' })
		fireEvent.click(screen.getByRole('button', { name: ACCESS }))
		expect(value.accessOf).toHaveBeenCalledWith(['a'], true)
		expect(onClose).toHaveBeenCalledTimes(3)
	})

	it('on a drone: no access zone', () => {
		wrap(
			<MeasureMenuItems
				entries={entries()}
				from={{ kind: 'asset', id: 'drone' }}
				onClose={vi.fn()}
			/>,
		)
		expect(screen.getByRole('button', { name: FROM })).toBeTruthy()
		expect(screen.queryByRole('button', { name: ACCESS })).toBeNull()
	})

	it('on a POI: the two entries, the POI as target', () => {
		const value = entries()
		wrap(<MeasureMenuItems entries={value} from={{ kind: 'poi', id: 'p' }} onClose={vi.fn()} />)
		expect(screen.queryByRole('button', { name: ACCESS })).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: NEAREST }))
		expect(value.nearestTo).toHaveBeenCalledWith({ kind: 'poi', id: 'p' })
	})

	it('on the map: the point clicked is the target', () => {
		const value = entries()
		const from = { kind: 'map' as const, lat: 44.7, lon: 5.4 }
		wrap(<MeasureMenuItems entries={value} from={from} onClose={vi.fn()} />)
		fireEvent.click(screen.getByRole('button', { name: NEAREST }))
		expect(value.nearestTo).toHaveBeenCalledWith({ kind: 'point', at: { lat: 44.7, lon: 5.4 } })
	})

	it('shows nothing where « Mesurer » is not offered (Observateur, Rejeu, closed Operation)', () => {
		const { container } = wrap(
			<MeasureMenuItems
				entries={entries({ available: false })}
				from={{ kind: 'asset', id: 'a' }}
				onClose={vi.fn()}
			/>,
		)
		expect(container.textContent).toBe('')
	})
})

describe('the map background menu with « Mesurer »', () => {
	const menu = (shown3d: boolean, value = entries()) =>
		wrap(
			<MapBackgroundMenu
				menu={{ lat: 44.7, lon: 5.4, x: 10, y: 10 }}
				{...{ canDispatchHere: false, canCreateAssetHere: true, canCreatePoiHere: true, shown3d }}
				{...{ onSwitchTo2d: vi.fn(), selectedAssetIds: new Set<string>(), onClose: vi.fn() }}
				{...{ placeAndDispatchAt: vi.fn(), createAssetAt: vi.fn(), createPoiAt: vi.fn() }}
			>
				{value.available && (
					<MeasureMenuItems
						entries={value}
						from={{ kind: 'map', lat: 44.7, lon: 5.4 }}
						onClose={vi.fn()}
					/>
				)}
			</MapBackgroundMenu>,
		)

	it('lists the two entries under the actions, after a separator', () => {
		menu(false)
		const labels = screen.getAllByRole('button').map((button) => button.textContent)
		expect(labels).toEqual(['Créer un moyen ici', 'Créer un POI ici', FROM, NEAREST])
		expect(screen.getByRole('separator')).toBeTruthy()
	})

	it('in 3D, gives way to the entry that lays the map flat', () => {
		menu(true)
		const labels = screen.getAllByRole('button').map((button) => button.textContent)
		expect(labels).toHaveLength(1)
		expect(labels[0]).not.toBe(FROM)
	})

	it('in 3D for whoever can only measure, still offers to lay the map flat', () => {
		wrap(
			<MapBackgroundMenu
				menu={{ lat: 44.7, lon: 5.4, x: 10, y: 10 }}
				{...{ canDispatchHere: false, canCreateAssetHere: false, canCreatePoiHere: false }}
				{...{ shown3d: true, onSwitchTo2d: vi.fn(), selectedAssetIds: new Set<string>() }}
				{...{ placeAndDispatchAt: vi.fn(), createAssetAt: vi.fn(), createPoiAt: vi.fn() }}
				onClose={vi.fn()}
			>
				<MeasureMenuItems
					entries={entries()}
					from={{ kind: 'map', lat: 1, lon: 1 }}
					onClose={vi.fn()}
				/>
			</MapBackgroundMenu>,
		)
		expect(screen.getAllByRole('button')).toHaveLength(1)
	})
})

describe('placeInView', () => {
	const view = { width: 1024, height: 768 }
	const size = { width: 240, height: 160 }

	it('opens at the pointer when there is room', () => {
		expect(placeInView({ x: 100, y: 100 }, size, view)).toEqual({ left: 100, top: 100 })
	})

	it('near the right and bottom edges, opens on the other side of the pointer', () => {
		expect(placeInView({ x: 1000, y: 700 }, size, view)).toEqual({ left: 760, top: 540 })
	})

	it('never leaves the window, even when it is taller than the room on both sides', () => {
		const tall = { width: 240, height: 700 }
		expect(placeInView({ x: 0, y: 400 }, tall, view)).toEqual({ left: 8, top: 8 })
	})
})
