import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const refreshLink = vi.fn().mockResolvedValue({})
vi.mock('@/lib/layer-import-api', () => ({
	LayerImportApiError: class extends Error {},
	refreshLink: (...args: unknown[]) => refreshLink(...args),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ layerLink: { list: { queryKey: () => ['layerLink.list'] } } }),
}))

const queryClient = new QueryClient()
const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

const { I18nextProvider } = await import('react-i18next')
const { LinkedLayerSheet } = await import('./linked-layer-sheet')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const layer = {
	id: '11111111-1111-4111-8111-111111111111',
	operationId: '22222222-2222-4222-8222-222222222222',
	parentLayerId: null,
	name: 'Limites communales',
	position: 0,
	color: null,
	strokeWidth: null,
	fillOpacity: null,
	styleRules: null,
	defaultVisible: true,
	createdByUserId: 'u1',
	createdAt: '2026-12-18T16:05:00.000Z',
	updatedAt: '2026-12-18T16:05:00.000Z',
}

function link(overrides = {}) {
	return {
		layerId: layer.id,
		operationId: layer.operationId,
		sourceKind: 'url' as const,
		sourceFormat: 'wfs',
		sourceUrl: 'https://data.geopf.fr/wfs/ows',
		sourceOptions: {},
		originalName: '',
		sizeBytes: 21 * 1024 * 1024,
		featureCount: 34812,
		perimeterOnly: false,
		numberSteps: null,
		status: 'ready' as const,
		errorMessage: null,
		refreshedAt: '2026-12-18T16:05:00.000Z',
		createdAt: '2026-12-18T16:05:00.000Z',
		...overrides,
	}
}

function renderSheet(linkOverrides = {}, canEdit = true) {
	return render(
		<QueryClientProvider client={queryClient}>
			<I18nextProvider i18n={i18n}>
				<LinkedLayerSheet
					operationId={layer.operationId}
					layer={layer}
					link={link(linkOverrides)}
					canEdit={canEdit}
					authorName="Camille Martin"
					mutations={{ remove: { mutate: vi.fn(), isPending: false } } as never}
					onBack={vi.fn()}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

describe('LinkedLayerSheet', () => {
	it('shows the source, the size, the author and the read-only mark', () => {
		renderSheet()
		expect(screen.getByText('Limites communales')).toBeTruthy()
		expect(screen.getByText('data.geopf.fr')).toBeTruthy()
		expect(screen.getByText('21 Mo')).toBeTruthy()
		expect(screen.getByText('Camille Martin')).toBeTruthy()
		expect(screen.getAllByText('lecture seule').length).toBeGreaterThan(0)
	})

	it('counts the objects of a converted file', () => {
		renderSheet()
		expect(screen.getByText(/34812 objets/)).toBeTruthy()
	})

	it('shows no object count for a copied PMTiles, only its size', () => {
		renderSheet({ sourceFormat: 'pmtiles', featureCount: 0, sizeBytes: 181 * 1024 * 1024 })
		expect(screen.queryByText(/\d+ objets?$/)).toBeNull()
		expect(screen.getByText('181 Mo')).toBeTruthy()
	})

	it('refreshes from the address with one click', async () => {
		renderSheet()
		await userEvent.click(screen.getByRole('button', { name: 'Actualiser' }))
		expect(refreshLink).toHaveBeenCalledWith(layer.operationId, layer.id, undefined)
		expect(invalidate).toHaveBeenCalledWith({ queryKey: ['layerLink.list'] })
	})

	it('shows the progress and blocks a second refresh while converting', () => {
		renderSheet({ status: 'running' })
		expect(screen.getByTestId('linked-running')).toBeTruthy()
		expect((screen.getByRole('button', { name: 'Actualiser' }) as HTMLButtonElement).disabled).toBe(
			true,
		)
	})

	it('shows the failure and keeps the previous version', () => {
		renderSheet({ status: 'failed', errorMessage: "La source n'a pas répondu." })
		expect(screen.getByTestId('linked-failed').textContent).toContain("La source n'a pas répondu.")
	})

	it('offers neither refresh nor removal to a reader', () => {
		renderSheet({}, false)
		expect(screen.queryByRole('button', { name: 'Actualiser' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
	})
})
