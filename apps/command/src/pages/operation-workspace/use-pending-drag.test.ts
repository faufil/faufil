import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { describe, expect, it, vi } from 'vitest'

import { usePendingDrag } from './use-pending-drag'

function fakeMapRef(project: (lngLat: [number, number]) => { x: number; y: number } | undefined) {
	return { current: { project } as unknown as MapRef } as RefObject<MapRef | null>
}

describe('usePendingDrag', () => {
	it('starts with nothing pending', () => {
		const { result } = renderHook(() =>
			usePendingDrag(
				fakeMapRef(() => undefined),
				vi.fn(),
			),
		)
		expect(result.current.pending).toBeNull()
	})

	it('handleDragEnd projects the drop through the map and parks it as pending', () => {
		const project = vi.fn(() => ({ x: 42, y: 84 }))
		const { result } = renderHook(() => usePendingDrag(fakeMapRef(project), vi.fn()))

		act(() => result.current.handleDragEnd('a1', 1.5, 2.5))

		expect(project).toHaveBeenCalledWith([2.5, 1.5])
		expect(result.current.pending).toEqual({ id: 'a1', lat: 1.5, lon: 2.5, x: 42, y: 84 })
	})

	it('falls back to 0,0 when the map has no projection yet', () => {
		const { result } = renderHook(() =>
			usePendingDrag(
				fakeMapRef(() => undefined),
				vi.fn(),
			),
		)

		act(() => result.current.handleDragEnd('a1', 1, 2))

		expect(result.current.pending).toEqual({ id: 'a1', lat: 1, lon: 2, x: 0, y: 0 })
	})

	it('confirm calls onConfirm with the pending drop and clears it', () => {
		const onConfirm = vi.fn()
		const { result } = renderHook(() =>
			usePendingDrag(
				fakeMapRef(() => ({ x: 1, y: 1 })),
				onConfirm,
			),
		)

		act(() => result.current.handleDragEnd('a1', 1.5, 2.5))
		act(() => result.current.confirm())

		expect(onConfirm).toHaveBeenCalledWith('a1', 1.5, 2.5)
		expect(result.current.pending).toBeNull()
	})

	it('confirm is a no-op when nothing is pending', () => {
		const onConfirm = vi.fn()
		const { result } = renderHook(() =>
			usePendingDrag(
				fakeMapRef(() => undefined),
				onConfirm,
			),
		)

		act(() => result.current.confirm())

		expect(onConfirm).not.toHaveBeenCalled()
	})

	it('cancel clears the pending drop without confirming', () => {
		const onConfirm = vi.fn()
		const { result } = renderHook(() =>
			usePendingDrag(
				fakeMapRef(() => ({ x: 1, y: 1 })),
				onConfirm,
			),
		)

		act(() => result.current.handleDragEnd('a1', 1.5, 2.5))
		act(() => result.current.cancel())

		expect(result.current.pending).toBeNull()
		expect(onConfirm).not.toHaveBeenCalled()
	})
})
