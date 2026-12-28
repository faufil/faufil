import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useSelectedThread, useVisibleMessageThread } from './visible-message-thread'

const THREAD = {
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'a1',
}

describe('visible message thread', () => {
	it('publishes the Messages tab selection while the tab is mounted', () => {
		const map = renderHook(() => useVisibleMessageThread())
		const tab = renderHook(() => useSelectedThread())
		expect(map.result.current).toBeNull()
		act(() => tab.result.current[1](THREAD))
		expect(map.result.current).toEqual(THREAD)
		act(() => tab.unmount())
		expect(map.result.current).toBeNull()
	})
})
