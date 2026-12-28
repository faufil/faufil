import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useLocateTarget } from './use-locate-target'
import type { LocateTarget } from './use-map-locate'

describe('useLocateTarget', () => {
	it('flies to a point once, even when it comes back after the time travel replay', () => {
		const flyTo = vi.fn()
		const mapRef = { current: { flyTo } as never }
		const point: LocateTarget = { kind: 'point', lat: 45.1, lon: 5.7 }
		const { rerender } = renderHook(
			(locateTarget: LocateTarget | null) =>
				useLocateTarget({ mapRef, locateTarget, pois: undefined, zones: undefined }),
			{ initialProps: point as LocateTarget | null },
		)
		rerender(null)
		rerender(point)
		expect(flyTo).toHaveBeenCalledTimes(1)

		// A new click on the same position is a new request.
		rerender({ ...point })
		expect(flyTo).toHaveBeenCalledTimes(2)
	})
})
