import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { PoiTourActions } from './PoiTourActions'

const mockData: { tours: unknown[]; liaison: 'established' | 'lost' } = {
	tours: [],
	liaison: 'established',
}
const mockAddStop = jest.fn(async (_input: unknown) => ({}))

jest.mock('../hooks/useLiaison', () => ({
	useLiaisonState: () => ({ status: mockData.liaison }),
}))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		tour: {
			list: {
				queryKey: (input: unknown) => ['tours', input],
				queryOptions: () => ({
					queryKey: ['tours'],
					queryFn: () => Promise.resolve(mockData.tours),
					initialData: mockData.tours,
				}),
			},
			advance: { mutationOptions: () => ({ mutationFn: jest.fn() }) },
			removeStop: { mutationOptions: () => ({ mutationFn: jest.fn() }) },
			reorder: { mutationOptions: () => ({ mutationFn: jest.fn() }) },
			addStop: {
				mutationOptions: (opts: object) => ({ mutationFn: mockAddStop, ...opts }),
			},
		},
		poiAssignment: {
			myCurrent: { queryKey: () => ['d'] },
			listActive: { queryKey: () => ['a'] },
			listRoutes: { queryKey: () => ['r'] },
			unassign: { mutationOptions: () => ({ mutationFn: jest.fn() }) },
		},
	}),
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let renderer: TestRenderer.ReactTestRenderer | null = null
beforeEach(() => {
	mockData.tours = []
	mockData.liaison = 'established'
	mockAddStop.mockClear()
})
afterEach(async () => {
	if (renderer) await act(() => renderer?.unmount())
	renderer = null
})

async function renderActions() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client },
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(PoiTourActions, {
						operationId: 'op-1',
						poiId: 'poi-1',
						assetId: 'asset-1',
					}),
				),
			),
		)
	})
	return (renderer as TestRenderer.ReactTestRenderer).root
}

const button = (root: TestRenderer.ReactTestInstance) =>
	root.findAll((n) => n.props.testID === 'poi-add-to-tour' && typeof n.type !== 'string')

const allText = (root: TestRenderer.ReactTestInstance) =>
	root
		.findAll((n) => String(n.type) === 'Text')
		.map((n) => n.children.join(''))
		.join('|')

describe('PoiTourActions', () => {
	it('adds the POI to the crew own Tournée', async () => {
		const root = await renderActions()
		expect(allText(root)).toContain('Ajouter à la tournée')
		await act(async () => {
			button(root)[0]?.props.onPress()
		})
		expect(mockAddStop).toHaveBeenCalledWith(
			{ assetId: 'asset-1', poiId: 'poi-1' },
			expect.anything(),
		)
	})

	it('is hidden once the POI is already planned in a Tournée', async () => {
		mockData.tours = [{ assetId: 'other', head: null, stops: [{ id: 's', poiId: 'poi-1' }] }]
		const root = await renderActions()
		expect(button(root)).toHaveLength(0)
	})

	it('is hidden when the POI is a Moyen current Dépêche', async () => {
		mockData.tours = [{ assetId: 'other', head: { poiId: 'poi-1' }, stops: [] }]
		const root = await renderActions()
		expect(button(root)).toHaveLength(0)
	})

	it('refuses with a clear message, and sends nothing, when the Liaison is lost', async () => {
		mockData.liaison = 'lost'
		const root = await renderActions()
		await act(async () => {
			button(root)[0]?.props.onPress()
		})
		expect(mockAddStop).not.toHaveBeenCalled()
		expect(allText(root)).toContain('Pas de liaison')
	})
})
