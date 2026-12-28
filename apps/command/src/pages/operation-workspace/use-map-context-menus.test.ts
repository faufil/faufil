import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useMapContextMenus } from './use-map-context-menus'

describe('useMapContextMenus', () => {
	it('starts with every menu closed', () => {
		const { result } = renderHook(() => useMapContextMenus())
		expect(result.current.menus).toEqual({
			poi: null,
			asset: null,
			group: null,
			zone: null,
			map: null,
		})
	})

	it('opening the POI menu closes every other menu', () => {
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openMapMenu({ lat: 1, lon: 2, x: 3, y: 4 }))
		act(() => result.current.openPoiMenu({ poi: { id: 'p1' } as never, x: 10, y: 20 }))

		expect(result.current.menus.map).toBeNull()
		expect(result.current.menus.poi).toEqual({ poi: { id: 'p1' }, x: 10, y: 20 })
	})

	it('opening the Asset menu closes the POI and map menus, but not the group menu', () => {
		// Matches the original inline callbacks exactly: openAssetMenu never
		// touched groupMenu (asset and its group menu are mutually triggered by the
		// same marker's selected/unselected branch, never both open at once in
		// practice, but the hook replicates the original behavior rather than
		// inventing a stricter rule).
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openPoiMenu({ poi: { id: 'p1' } as never, x: 0, y: 0 }))
		act(() => result.current.openGroupMenu({ x: 1, y: 1 }))
		act(() => result.current.openAssetMenu({ asset: { id: 'a1' } as never, x: 5, y: 6 }))

		expect(result.current.menus.poi).toBeNull()
		expect(result.current.menus.group).not.toBeNull()
		expect(result.current.menus.asset).toEqual({ asset: { id: 'a1' }, x: 5, y: 6 })
	})

	it('opening the Zone menu closes every other menu, including group', () => {
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openGroupMenu({ x: 1, y: 1 }))
		act(() => result.current.openZoneMenu({ zone: { id: 'z1' } as never, x: 7, y: 8 }))

		expect(result.current.menus.group).toBeNull()
		expect(result.current.menus.zone).toEqual({ zone: { id: 'z1' }, x: 7, y: 8 })
	})

	it('closeAll closes every menu at once', () => {
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openMapMenu({ lat: 1, lon: 2, x: 3, y: 4 }))
		act(() => result.current.closeAll())

		expect(result.current.menus).toEqual({
			poi: null,
			asset: null,
			group: null,
			zone: null,
			map: null,
		})
	})

	it('closeAssetMenus closes both the Asset menu and the group menu together', () => {
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openAssetMenu({ asset: { id: 'a1' } as never, x: 0, y: 0 }))
		// Force the group menu open too (bypassing the mutual exclusion openAssetMenu
		// itself doesn't enforce, see above) to prove closeAssetMenus clears both.
		act(() => result.current.openGroupMenu({ x: 1, y: 1 }))
		act(() => result.current.closeAssetMenus())

		expect(result.current.menus.asset).toBeNull()
		expect(result.current.menus.group).toBeNull()
	})

	it('each individual close function only closes its own menu', () => {
		const { result } = renderHook(() => useMapContextMenus())
		act(() => result.current.openPoiMenu({ poi: { id: 'p1' } as never, x: 0, y: 0 }))
		act(() => result.current.closeZoneMenu())

		expect(result.current.menus.poi).not.toBeNull()
	})
})
