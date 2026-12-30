import { createI18nInstance } from '@faufil/i18n'
import { act, render, renderHook, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Voir les autres » on the opened-Operation banner narrows Pilotage like any other filter.
const workspace: { current: Record<string, unknown> | null } = { current: null }
vi.mock('./workspace-context', () => ({ useOptionalOperationWorkspace: () => workspace.current }))

const { I18nextProvider } = await import('react-i18next')
const { useEquipesFilter } = await import('./use-equipes-filter')
const { NoPositionMark } = await import('./no-position-mark')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const assets = ['a1', 'a2', 'a3'].map((id) => ({ id, name: id, teamId: null, statusId: null }))
const clear = vi.fn()

beforeEach(() => {
	clear.mockReset()
	workspace.current = { missingPositionFilter: { ids: new Set(['a2']), show: vi.fn(), clear } }
})

function useFilter(suspended = false) {
	return useEquipesFilter({ assets, teams: [], crew: [], statuses: [], suspended })
}

describe('Pilotage on « Voir les autres »', () => {
	it('keeps only the Moyens the banner named, and counts as one active filter', () => {
		const { result } = renderHook(() => useFilter())
		expect([...result.current.filteredOut]).toEqual(['a1', 'a3'])
		expect(result.current.filterActive).toBe(true)
		expect(result.current.activeCount).toBe(1)
	})

	it('goes with « Tout afficher »', () => {
		const { result } = renderHook(() => useFilter())
		act(() => result.current.clear())
		expect(clear).toHaveBeenCalled()
	})

	it('is off in edit mode', () => {
		const { result } = renderHook(() => useFilter(true))
		expect(result.current.filteredOut.size).toBe(0)
		expect(result.current.filterActive).toBe(false)
	})

	it('does nothing outside a workspace (public space)', () => {
		workspace.current = null
		const { result } = renderHook(() => useFilter())
		expect(result.current.filteredOut.size).toBe(0)
	})
})

describe('NoPositionMark', () => {
	function renderMark(status: string, code: 'available' | 'unavailable' = 'available') {
		workspace.current = { operation: { status } }
		return render(
			<I18nextProvider i18n={i18n}>
				<NoPositionMark show status={code} />
			</I18nextProvider>,
		)
	}

	it('says « Sans position » once the Operation is open', () => {
		renderMark('ACTIVE')
		expect(screen.getByTestId('moyen-no-position').textContent).toBe('Sans position')
	})

	it('says nothing in preparation, nor for an Indisponible Moyen', () => {
		renderMark('PREPARING')
		expect(screen.queryByTestId('moyen-no-position')).toBeNull()
		renderMark('ACTIVE', 'unavailable')
		expect(screen.queryByTestId('moyen-no-position')).toBeNull()
	})
})
