import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { planImport } from '@/lib/layer-import-plan'

const summarizeUrl = vi.fn()
vi.mock('@/lib/layer-import-api', () => ({
	LayerImportApiError: class extends Error {},
	commitImport: vi.fn(),
	summarizeFile: vi.fn(),
	summarizeUrl: (...args: unknown[]) => summarizeUrl(...args),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		layer: { tree: { queryOptions: () => ({ queryKey: ['tree'], queryFn: () => null }) } },
	}),
}))
vi.mock('../use-layer-mutations', () => ({ useLayerMutations: () => ({ update: {} }) }))
vi.mock('../../import-wizard-dialog', () => ({ ImportWizardDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { LayerImportWizard } = await import('./layer-import-wizard')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const SOURCE = {
	url: 'https://example.org/data/arcep-4g-orange.pmtiles',
	format: 'pmtiles' as const,
	layer: 'couverture',
}

// What the server answers for a PMTiles it will copy as is.
const STAGE = {
	stageId: '00000000-0000-4000-8000-000000000000',
	format: 'pmtiles' as const,
	featureCount: 0,
	byGeometry: { point: 0, line: 0, polygon: 0 },
	validCount: 0,
	invalidCount: 0,
	attributes: [],
	crs: { name: 'WGS 84 / Pseudo-Mercator', epsg: 3857 },
	extent: [-5.2, 41.3, 9.6, 51.1] as [number, number, number, number],
	inPerimeterCount: null,
	layerNames: ['couverture'],
	asLinkedLayer: true,
	sizeBytes: 150 * 1024 * 1024,
}

describe('importing a PMTiles of the catalog', () => {
	it('is always a Calque lié, with nothing to keep in the Périmètre', () => {
		const plan = planImport(STAGE, { perimeterOnly: false, isFile: false, fileName: '' })
		expect(plan).toMatchObject({ linked: true, perimeterOffer: null, poiAndZonesAvailable: false })
	})

	it('shows the name, the source and the size, then where to file the Calque lié', async () => {
		summarizeUrl.mockResolvedValue(STAGE)
		render(
			<QueryClientProvider client={new QueryClient()}>
				<I18nextProvider i18n={i18n}>
					<LayerImportWizard
						open
						onOpenChange={vi.fn()}
						operationId="op"
						perimeter={null}
						poiTypes={[]}
						zoneTypes={[]}
						preset={{ parentLayerId: null, source: SOURCE, name: 'Couverture 4G Orange' }}
						onImage={vi.fn()}
					/>
				</I18nextProvider>
			</QueryClientProvider>,
		)

		const summary = await screen.findByTestId('import-summary')
		expect(summary.textContent).toContain('Couverture 4G Orange')
		expect(summary.textContent).toContain('example.org')
		expect(screen.getByTestId('import-copied-size').textContent).toBe('150 Mo')
		expect(summary.textContent).not.toContain('Pseudo-Mercator')
		expect(summary.textContent).not.toContain('Périmètre')

		await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
		expect(screen.getByText('Où ranger ce calque lié ?')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Créer le calque lié' })).toBeTruthy()
	})
})
