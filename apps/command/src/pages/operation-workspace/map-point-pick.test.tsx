import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'
import { describe, expect, it, vi } from 'vitest'

import { MapPointPickBanner, useMapPointPick } from './map-point-pick'

const click = { lngLat: { lat: 44.6871, lng: 5.4602 } } as MapLayerMouseEvent

describe('Choisir sur la carte', () => {
	it('answers the request with the next map click, once', () => {
		const onPick = vi.fn()
		const { result } = renderHook(() => useMapPointPick())
		act(() => result.current.start({ onPick, onCancel: vi.fn() }))
		expect(result.current.active).toBe(true)
		act(() => result.current.mapClick(click))
		expect(onPick).toHaveBeenCalledWith({ lat: 44.6871, lon: 5.4602 })
		expect(result.current.active).toBe(false)
	})

	it('gives up on « Annuler » or Échap', () => {
		const onCancel = vi.fn()
		const { result } = renderHook(() => useMapPointPick())
		act(() => result.current.start({ onPick: vi.fn(), onCancel }))
		const { rerender } = render(<MapPointPickBanner pick={result.current} />)
		expect(screen.getByText('workspace.messages.place.clickMap')).not.toBeNull()
		fireEvent.keyDown(window, { key: 'Escape' })
		expect(onCancel).toHaveBeenCalledTimes(1)
		rerender(<MapPointPickBanner pick={result.current} />)
		expect(screen.queryByText('workspace.messages.place.clickMap')).toBeNull()

		act(() => result.current.start({ onPick: vi.fn(), onCancel }))
		rerender(<MapPointPickBanner pick={result.current} />)
		fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }))
		expect(onCancel).toHaveBeenCalledTimes(2)
	})
})
