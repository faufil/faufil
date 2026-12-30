import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'
import { describe, expect, it, vi } from 'vitest'

import type { PoiRow } from '../dialogs'
import type { AssetRow, AssetStatusRow, LivePosition } from '../operation-map-types'
import { useOperationMapMeasure } from './use-operation-map-measure'

// The server calls are not what these tests are about.
vi.mock('./use-map-measure', async (original) => ({
	...(await original<typeof import('./use-map-measure')>()),
	useMeasureRouteCall: () => vi.fn(),
}))
vi.mock('./between-sources', async (original) => ({
	...(await original<typeof import('./between-sources')>()),
	useTravelTimesCalls: () => ({ run: vi.fn(), runToward: vi.fn() }),
}))
const toggleArea = vi.fn()
vi.mock('./use-access-areas', () => ({
	useAccessAreas: () => ({ rings: null, toggle: toggleArea, checkOnly: vi.fn() }),
}))

// The workspace holds « Mesurer » open, as use-phone-sheet.ts does.
const sheet = {
	measureOpen: false,
	setMeasureOpen: (_: boolean) => {},
	setSheetHeight: vi.fn(),
	measureEntries: { current: null as unknown },
}
vi.mock('../workspace-context', () => ({
	useOptionalOperationWorkspace: () => ({ phoneSheet: sheet, selectOnly: vi.fn() }),
}))

const status = { id: 's', label: 'Disponible', color: '#1d7a3e' } as unknown as AssetStatusRow
const assets = [
	{ id: 'a', name: 'Binôme Laval', statusId: 's' },
	{ id: 'b', name: '4x4 Die', statusId: 's' },
] as AssetRow[]
const positions = {
	a: { assetId: 'a', lat: 44.7, lon: 5.4, recordedAt: new Date().toISOString() },
	b: { assetId: 'b', lat: 44.75, lon: 5.37, recordedAt: new Date().toISOString() },
} as unknown as Record<string, LivePosition>
const pois = [{ id: 'p', name: 'Local', lat: 44.76, lon: 5.36 }] as PoiRow[]

function useMeasure(phone: boolean, isReadOnlyViewer = false) {
	const [open, setOpen] = useState(false)
	sheet.measureOpen = open
	sheet.setMeasureOpen = setOpen
	return useOperationMapMeasure({
		...{ operationId: 'op', mapRef: { current: null }, phone, replayActive: false },
		...{ operationClosed: false, isReadOnlyViewer, drawFlat: false, drawSessionOpen: false },
		...{ onDrawModeChange: vi.fn(), onDrawPerimeterModeChange: vi.fn(), setEditingZoneId: vi.fn() },
		contextMenus: { menus: {} } as never,
		...{ positions, assets, pois, statuses: [status], assetTypes: [] },
		filteredOutAssetIds: new Set(),
	})
}

const click = { lngLat: { lat: 44.72, lng: 5.39 } } as MapLayerMouseEvent

describe('useOperationMapMeasure on a phone', () => {
	it('opens at the medium height of the panel', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.toggle())
		expect(result.current.active).toBe(true)
		expect(sheet.setSheetHeight).toHaveBeenCalledWith('medium')
	})

	it('gives the long-press entries, and hands them to the selection bar', () => {
		const { result } = renderHook(() => useMeasure(true))
		expect(result.current.entries.available).toBe(true)
		expect(sheet.measureEntries.current).toBe(result.current.entries)
	})

	it('gives an Observateur no entry', () => {
		expect(renderHook(() => useMeasure(true, true)).result.current.entries.available).toBe(false)
	})

	it('opens « Zone d’accès » from « Voir la zone d’accès », at the medium height', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.entries.accessOf(['a'], true))
		expect(result.current.active).toBe(true)
		expect(result.current.tab).toBe('access')
		expect(sheet.setSheetHeight).toHaveBeenCalledWith('medium')
	})

	it('ticks or unticks a Moyen touched on « Zone d’accès », and leaves a POI alone', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.toggle())
		act(() => result.current.setTab('access'))
		act(() => result.current.pick?.({ kind: 'asset', id: 'b' }))
		act(() => result.current.pick?.({ kind: 'poi', id: 'p' }))
		expect(toggleArea).toHaveBeenCalledTimes(1)
		expect(toggleArea).toHaveBeenCalledWith('b')
	})

	it('keeps the point of « Mesurer depuis ici » when the workspace holds the panel open', () => {
		const { result } = renderHook(() => useMeasure(false))
		act(() => result.current.entries.measureFrom({ kind: 'map', lat: 44.72, lon: 5.39 }))
		expect(result.current.active).toBe(true)
		expect(result.current.placed).toHaveLength(1)
		act(() => result.current.close())
		expect(result.current.placed).toEqual([])
	})

	it('adds no point when the map is touched or moved: the viseur adds them', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.toggle())
		const otherwise = vi.fn()
		act(() => result.current.mapClick(otherwise)(click))
		expect(otherwise).toHaveBeenCalled()
		expect(result.current.placed).toEqual([])
	})

	it('makes a Moyen or a POI touched on « Entre moyens » the target', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.toggle())
		act(() => result.current.setTab('between'))
		act(() => result.current.pick?.({ kind: 'poi', id: 'p' }))
		expect(result.current.between.toward.target).toEqual({ kind: 'poi', id: 'p' })
	})

	it('snaps the viseur only to what the map shows', () => {
		const { result } = renderHook(() => useMeasure(true))
		act(() => result.current.toggle())
		expect(result.current.aim.map((c) => c.id)).toEqual(['a', 'b', 'p'])
	})
})

describe('useOperationMapMeasure across 768 px', () => {
	it('keeps the measure, its points and its tab, both ways', () => {
		const { result, rerender } = renderHook(({ phone }) => useMeasure(phone), {
			initialProps: { phone: false },
		})
		act(() => result.current.toggle())
		act(() => result.current.mapClick(vi.fn())(click))
		rerender({ phone: true })
		expect(result.current.active).toBe(true)
		expect(result.current.placed).toHaveLength(1)
		rerender({ phone: false })
		expect(result.current.placed).toHaveLength(1)
	})

	it('shows a table opened on a desktop as « Entre moyens », and gives it back', () => {
		const { result, rerender } = renderHook(({ phone }) => useMeasure(phone), {
			initialProps: { phone: false },
		})
		act(() => result.current.toggle())
		act(() => result.current.setTab('between'))
		act(() => result.current.table.openTable())
		expect(result.current.table.open).toBe(true)
		rerender({ phone: true })
		expect(result.current.table.open).toBe(false)
		expect(result.current.tab).toBe('between')
		rerender({ phone: false })
		expect(result.current.table.open).toBe(true)
	})

	it('keeps « Zone d’accès » open, both ways', () => {
		const { result, rerender } = renderHook(({ phone }) => useMeasure(phone), {
			initialProps: { phone: false },
		})
		act(() => result.current.toggle())
		act(() => result.current.setTab('access'))
		rerender({ phone: true })
		expect(result.current.tab).toBe('access')
		expect(result.current.active).toBe(true)
		rerender({ phone: false })
		expect(result.current.tab).toBe('access')
	})

	it('a desktop click on a Moyen in « Zone d’accès » does what it always did', () => {
		const { result } = renderHook(() => useMeasure(false))
		act(() => result.current.toggle())
		act(() => result.current.setTab('access'))
		expect(result.current.pick).toBeNull()
	})
})
