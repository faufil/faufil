import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PoiRow } from '../dialogs'
import type { AssetRow, LivePosition } from '../operation-map-types'
import { useMapContextMenus } from '../use-map-context-menus'
import { useOperationMapMeasure } from './use-operation-map-measure'

const mock = vi.hoisted(() => ({ selected: new Set<string>() }))

// The server is never reached: the tabs' state is what these tests read.
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync: () => new Promise(() => {}) }),
}))
vi.mock('@/lib/trpc', () => {
	const call = { mutationOptions: () => ({}) }
	return {
		useTRPC: () => ({ mapMeasure: { route: call, travelTimes: call, accessAreas: call } }),
	}
})
vi.mock('../workspace-context', () => ({
	useOptionalOperationWorkspace: () => ({ selectedAssetIds: mock.selected, selectOnly: vi.fn() }),
}))

const asset = (id: string, assetTypeId: string) =>
	({ id, name: id, statusId: 'ok', assetTypeId }) as AssetRow
const at = (lat: number) =>
	({ lat, lon: 5.4, lastCapturedAt: new Date().toISOString() }) as unknown as LivePosition

const assets = [asset('a', 'foot'), asset('b', 'car'), asset('c', 'car'), asset('d', 'drone')]
const positions = { a: at(44.7), b: at(44.71), c: at(44.72), d: at(44.73) }
const pois = [{ id: 'p', name: 'Local', lat: 44.75, lon: 5.37 }] as PoiRow[]
const assetTypes = [
	{ id: 'foot', profile: 'pedestrian' },
	{ id: 'car', profile: 'vehicle' },
	{ id: 'drone', profile: 'aerial' },
] as Parameters<typeof useOperationMapMeasure>[0]['assetTypes']

function useMeasure(roles: { isReadOnlyViewer?: boolean; replayActive?: boolean } = {}) {
	const contextMenus = useMapContextMenus()
	return useOperationMapMeasure({
		...{ operationId: 'op', mapRef: { current: null }, phone: false, replayActive: false },
		operationClosed: false,
		...{ isReadOnlyViewer: false, drawFlat: false, drawSessionOpen: false, ...roles },
		...{ onDrawModeChange: vi.fn(), onDrawPerimeterModeChange: vi.fn(), setEditingZoneId: vi.fn() },
		...{ contextMenus, positions, assets, pois, assetTypes },
		statuses: [{ id: 'ok', code: 'available' }] as Parameters<
			typeof useOperationMapMeasure
		>[0]['statuses'],
		filteredOutAssetIds: new Set(),
	})
}

beforeEach(() => {
	mock.selected = new Set()
})

describe('the ways into « Mesurer »', () => {
	it('« Mesurer depuis ici » on the map opens Distance with the point placed', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.measureFrom({ kind: 'map', lat: 44.6, lon: 5.3 }))
		expect(result.current.active).toBe(true)
		expect(result.current.tab).toBe('distance')
		expect(result.current.placed.map(({ lat, lon }) => [lat, lon])).toEqual([[44.6, 5.3]])
	})

	it('« Mesurer depuis ici » on a Moyen starts from that Moyen, replacing earlier points', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.measureFrom({ kind: 'map', lat: 44.6, lon: 5.3 }))
		act(() => result.current.entries.measureFrom({ kind: 'asset', id: 'b' }))
		expect(result.current.placed.map(({ point }) => point)).toEqual([{ kind: 'asset', id: 'b' }])
	})

	it('« Voir qui est le plus proche » opens « Entre moyens » in travel time toward the POI', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.nearestTo({ kind: 'poi', id: 'p' }))
		expect(result.current.tab).toBe('between')
		expect(result.current.between.mode).toBe('travel')
		expect(result.current.between.toward.target).toEqual({ kind: 'poi', id: 'p' })
		expect(result.current.between.toward.at).toEqual({ lat: 44.75, lon: 5.37 })
	})

	it('« Voir qui est le plus proche » on the map aims at the point clicked', () => {
		const { result } = renderHook(() => useMeasure())
		const target = { kind: 'point' as const, at: { lat: 44.6, lon: 5.3 } }
		act(() => result.current.entries.nearestTo(target))
		expect(result.current.between.toward.target).toEqual(target)
		expect(result.current.between.toward.waitingForClick).toBe(false)
	})

	it("« Voir la zone d'accès » ticks only that Moyen, at 15 min, even with another selected", () => {
		mock.selected = new Set(['b'])
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.accessOf(['a'], true))
		expect(result.current.tab).toBe('access')
		expect(result.current.access.minutes).toEqual([15])
		const ticked = result.current.access.rows.filter((row) => row.checked)
		expect(ticked.map((row) => row.asset.id)).toEqual(['a'])
	})

	it('from a menu while the tab is open, it ticks the new Moyen and goes back to 15 min', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.accessOf(['a'], true))
		act(() => result.current.access.pickMinutes(5))
		act(() => result.current.entries.accessOf(['b'], true))
		expect(result.current.access.minutes).toEqual([15])
		const ticked = result.current.access.rows.filter((row) => row.checked)
		expect(ticked.map((row) => row.asset.id)).toEqual(['b'])
	})

	it("« Zone d'accès » of the selection bar keeps the durations chosen and leaves the drone out", () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.accessOf(['a'], true))
		act(() => result.current.access.pickMinutes(5))
		act(() => result.current.entries.accessOf(['b', 'd']))
		expect(result.current.access.minutes).toEqual([15, 5])
		const ticked = result.current.access.rows.filter((row) => row.checked)
		expect(ticked.map((row) => row.asset.id)).toEqual(['b'])
	})

	it('a drone or a boat has no access zone', () => {
		const { result } = renderHook(() => useMeasure())
		expect(['a', 'b', 'd'].map(result.current.entries.hasArea)).toEqual([true, true, false])
	})

	it('« Mesurer » of the selection bar limits « Entre moyens » to the Moyens taken at the click', () => {
		const { result } = renderHook(() => useMeasure())
		const picked = ['a', 'b', 'd']
		act(() => result.current.entries.betweenAmong(picked))
		picked.push('c') // The selection changes afterwards
		expect(result.current.tab).toBe('between')
		expect(result.current.between.toward.target).toEqual({ kind: 'all' })
		expect(result.current.between.assets.map((a) => a.id)).toEqual(['a', 'b', 'd'])
		expect(result.current.between.scope?.ids.size).toBe(3)
	})

	it('« Tous les moyens » leaves the selection, and so does closing the panel', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.betweenAmong(['a', 'b']))
		act(() => result.current.between.scope?.clear())
		expect(result.current.between.assets).toHaveLength(4)
		act(() => result.current.entries.betweenAmong(['a', 'b']))
		act(() => result.current.toggle())
		act(() => result.current.toggle())
		act(() => result.current.setTab('between'))
		expect(result.current.between.scope).toBeNull()
		expect(result.current.between.assets).toHaveLength(4)
	})

	it('a menu entry drops the scope the selection bar set', () => {
		const { result } = renderHook(() => useMeasure())
		act(() => result.current.entries.betweenAmong(['a', 'b']))
		act(() => result.current.entries.nearestTo({ kind: 'asset', id: 'c' }))
		expect(result.current.between.scope).toBeNull()
	})

	it.each([
		['the Observateur', { isReadOnlyViewer: true }],
		['the Rejeu', { replayActive: true }],
	])('is not offered to %s', (_, roles) => {
		const { result } = renderHook(() => useMeasure(roles))
		expect(result.current.entries.available).toBe(false)
	})
})
