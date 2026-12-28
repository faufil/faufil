import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const search = vi.hoisted(() => ({ tab: 'history' as string | undefined }))
vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useSearch: () => search }),
	useNavigate: () => vi.fn(),
}))

import { useAssetSheetTab } from './asset-sheet-tabs'

// « Historique » is mounted only as the tab shown, and reads `listEvents` only then:
// an address asking for it does not open it for whoever may not see it.
describe('useAssetSheetTab', () => {
	it('opens « Historique » when the address asks for it', () => {
		const { result } = renderHook(() => useAssetSheetTab(false, false))
		expect(result.current.tab).toBe('history')
	})

	it('gives the Observateur « Maintenant » instead', () => {
		const { result } = renderHook(() => useAssetSheetTab(false, true))
		expect(result.current.tabs).not.toContain('history')
		expect(result.current.tab).toBe('now')
	})
})
