import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeApiError extends Error {
	constructor(readonly code: string) {
		super(code)
	}
}
const stageFeatures = vi.fn()
vi.mock('@/lib/layer-import-api', () => ({
	LayerImportApiError: FakeApiError,
	stageFeatures: (...args: unknown[]) => stageFeatures(...args),
}))
const create = vi.fn()
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		importBatch: {
			list: { queryKey: () => ['batches'] },
			create: {
				mutationOptions: (options: object) => ({
					...options,
					mutationFn: async (input: unknown) => {
						create(input)
						return { name: 'Stations' }
					},
				}),
			},
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { ImportWizardDialog } = await import('./import-wizard-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const square = (x: number) => [
	[
		[x, 45],
		[x + 0.01, 45],
		[x + 0.01, 45.01],
		[x, 45],
	],
]
// What the server hands over: points named by the reading, a polygon split in two, a line.
const READING = {
	type: 'FeatureCollection',
	features: [
		{
			type: 'Feature',
			properties: { name: 'Station 1' },
			geometry: { type: 'Point', coordinates: [4.8, 45.7] },
		},
		{
			type: 'Feature',
			properties: { name: 'Station 2' },
			geometry: { type: 'Point', coordinates: [4.9, 45.7] },
		},
		{
			type: 'Feature',
			properties: { name: 'Parcelle' },
			geometry: { type: 'Polygon', coordinates: square(4) },
		},
		{
			type: 'Feature',
			properties: { name: 'Parcelle' },
			geometry: { type: 'Polygon', coordinates: square(5) },
		},
		{
			type: 'Feature',
			properties: { name: 'Rue' },
			geometry: {
				type: 'LineString',
				coordinates: [
					[4, 45],
					[5, 46],
				],
			},
		},
	],
}

const SOURCE = {
	stageId: 'stage',
	perimeterOnly: true,
	lotName: 'Stations Vélo’v',
	sourceFilename: 'data.grandlyon.com',
	format: 'geojson' as const,
}

function renderWizard() {
	const onBack = vi.fn()
	const onError = vi.fn()
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<ImportWizardDialog
					open
					onOpenChange={vi.fn()}
					operationId="op"
					poiTypes={[
						{ id: '11111111-1111-4111-8111-111111111111', name: 'Point d’eau' },
						{ id: '22222222-2222-4222-8222-222222222222', name: 'Station' },
					]}
					zoneTypes={[{ id: '33333333-3333-4333-8333-333333333333', name: 'Secteur' }]}
					source={SOURCE}
					onBack={onBack}
					onError={onError}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
	return { onBack, onError }
}

describe('ImportWizardDialog', () => {
	beforeEach(() => {
		stageFeatures.mockReset()
		create.mockReset()
	})

	it('imports what the server read, every point with the Type chosen for all', async () => {
		stageFeatures.mockResolvedValue(READING)
		renderWizard()
		expect(stageFeatures).toHaveBeenCalledWith({
			operationId: 'op',
			stageId: 'stage',
			perimeterOnly: true,
		})
		expect(await screen.findByText('lignes, ignorées')).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
		expect((screen.getByLabelText('Nom du lot') as HTMLInputElement).value).toBe('Stations Vélo’v')
		await userEvent.selectOptions(
			screen.getByLabelText('Correspondance attribut → Type de POI'),
			'',
		)
		await userEvent.selectOptions(screen.getByLabelText('Type de tous les points'), 'Station')
		await userEvent.click(screen.getByRole('button', { name: 'Importer 4 objets' }))
		await waitFor(() => expect(create).toHaveBeenCalled())
		const input = create.mock.calls[0]?.[0]
		expect(input).toMatchObject({
			name: 'Stations Vélo’v',
			sourceFilename: 'data.grandlyon.com',
			format: 'geojson',
			zoneTypeId: '33333333-3333-4333-8333-333333333333',
		})
		expect(input.pois).toEqual([
			{ name: 'Station 1', lon: 4.8, lat: 45.7, poiTypeId: '22222222-2222-4222-8222-222222222222' },
			{ name: 'Station 2', lon: 4.9, lat: 45.7, poiTypeId: '22222222-2222-4222-8222-222222222222' },
		])
		expect(input.zones).toHaveLength(2)
	})

	it('goes back to the single wizard, its reading untouched', async () => {
		stageFeatures.mockResolvedValue(READING)
		const { onBack } = renderWizard()
		await screen.findByText('lignes, ignorées')
		await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
		expect(onBack).toHaveBeenCalled()
		expect(create).not.toHaveBeenCalled()
	})

	it('hands an expired reading back to the single wizard', async () => {
		const expired = new FakeApiError('stage-expired')
		stageFeatures.mockRejectedValue(expired)
		const { onError } = renderWizard()
		await waitFor(() => expect(onError).toHaveBeenCalledWith(expired))
	})
})
