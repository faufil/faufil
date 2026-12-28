import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// `poi-panel.tsx` used to render "Aucun point ni zone posé pour
// l'instant" whenever `poi.list`/`zone.list` returned no data, whether that
// meant a genuinely empty Operation or a failed request. This test locks in
// the fix: an errored query must render the error state, never the empty one.
const useQueryMock = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useQuery: (...args: unknown[]) => useQueryMock(...args),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// Every `trpc.<router>.<procedure>.queryOptions(...)`/`.mutationOptions(...)`
// call just needs to not throw — `useQuery`/`useMutation` are mocked above and
// ignore their argument entirely, so the exact shape returned here never matters.
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { PoiPanel } = await import('./poi-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderPanel() {
	return render(
		<I18nextProvider i18n={i18n}>
			<PoiPanel
				operationId="op-1"
				poiTypes={[]}
				zoneTypes={[]}
				viewportCenter={undefined}
				mapBounds={null}
				canManage={true}
				isReadOnlyViewer={false}
				drawModeActive={false}
				onStartZoneDraw={vi.fn()}
				onCancelZoneDraw={vi.fn()}
				onDeletePoi={vi.fn()}
				onAssignPoi={vi.fn()}
				onEditPoi={vi.fn()}
				onDeleteZone={vi.fn()}
				onEditZone={vi.fn()}
				onLocate={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

describe('PoiPanel', () => {
	it('shows the empty state when poi.list and zone.list both answer with no rows', () => {
		useQueryMock.mockReturnValue({ data: [], isError: false, refetch: vi.fn() })

		renderPanel()

		expect(screen.getByText("Aucun point ni zone posé pour l'instant.")).toBeTruthy()
	})

	it('shows the error state (not the empty state) when poi.list fails', () => {
		useQueryMock.mockReturnValue({ data: undefined, isError: true, refetch: vi.fn() })

		renderPanel()

		expect(screen.getByText('Impossible de charger les points et zones. Réessayez.')).toBeTruthy()
		expect(screen.queryByText("Aucun point ni zone posé pour l'instant.")).toBeNull()
		expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
	})
})
