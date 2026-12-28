import { renderHook, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import type { MapStyleId } from '@/lib/map-styles'
import { useBasemapFallback } from '@/lib/use-basemap-fallback'

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }))

const unreachable = () => vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
const reachable = () => vi.fn<typeof fetch>().mockResolvedValue(new Response())

describe('useBasemapFallback', () => {
	it('shows « Rues » and says so when the chosen basemap cannot be reached', async () => {
		const fetchImpl = unreachable()
		const { result } = renderHook(() =>
			useBasemapFallback('positron', { hasInstanceStyle: true, fetchImpl }),
		)
		expect(result.current).toBe('positron')
		await waitFor(() => expect(result.current).toBe('streets'))
		expect(toast.warning).toHaveBeenCalledWith('workspace.map.basemapUnavailable')
	})

	it('keeps the chosen basemap when it can be reached', async () => {
		const fetchImpl = reachable()
		const { result } = renderHook(() =>
			useBasemapFallback('satellite', { hasInstanceStyle: true, fetchImpl }),
		)
		await waitFor(() => expect(fetchImpl).toHaveBeenCalled())
		expect(fetchImpl.mock.calls[0]?.[0]).toContain('/0/0/0')
		expect(result.current).toBe('satellite')
	})

	it('probes the IGN tiles for « Plan IGN », not its style served by the instance', async () => {
		const fetchImpl = reachable()
		renderHook(() => useBasemapFallback('ign-plan', { hasInstanceStyle: true, fetchImpl }))
		await waitFor(() => expect(fetchImpl).toHaveBeenCalled())
		expect(fetchImpl.mock.calls[0]?.[0]).toContain('data.geopf.fr')
	})

	it('fetches nothing for « Rues » on an instance with its own style', () => {
		const fetchImpl = unreachable()
		const { result } = renderHook(() =>
			useBasemapFallback('streets', { hasInstanceStyle: true, fetchImpl }),
		)
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(result.current).toBe('streets')
	})

	it('fetches nothing without an instance style', () => {
		const fetchImpl = unreachable()
		const { result } = renderHook(() =>
			useBasemapFallback('positron', { hasInstanceStyle: false, fetchImpl }),
		)
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(result.current).toBe('positron')
	})

	it('shows a basemap chosen after the failure', async () => {
		const fetchImpl = unreachable()
		const { result, rerender } = renderHook(
			({ id }: { id: MapStyleId }) => useBasemapFallback(id, { hasInstanceStyle: true, fetchImpl }),
			{ initialProps: { id: 'positron' as MapStyleId } },
		)
		await waitFor(() => expect(result.current).toBe('streets'))
		fetchImpl.mockResolvedValue(new Response())
		rerender({ id: 'topo' })
		expect(result.current).toBe('topo')
	})
})
