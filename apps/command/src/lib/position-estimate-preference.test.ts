import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
	loadShowPositionEstimate,
	setShowPositionEstimate,
	useShowPositionEstimate,
} from './position-estimate-preference'

afterEach(() => window.localStorage.clear())

describe('Position estimée preference', () => {
	it('is off on a device that never turned it on', () => {
		expect(loadShowPositionEstimate(window.localStorage)).toBe(false)
		expect(renderHook(() => useShowPositionEstimate()).result.current).toBe(false)
	})

	it('is kept on the device and read by every reader at once', () => {
		const first = renderHook(() => useShowPositionEstimate())
		const second = renderHook(() => useShowPositionEstimate())
		act(() => setShowPositionEstimate(true))
		expect(first.result.current).toBe(true)
		expect(second.result.current).toBe(true)
		expect(loadShowPositionEstimate(window.localStorage)).toBe(true)
		act(() => setShowPositionEstimate(false))
		expect(first.result.current).toBe(false)
	})
})
