import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { ChangeAssetSheet } from './ChangeAssetSheet'
import { Text } from './Text'

// « Choisir un Moyen »: the same sheet as « Changer de Moyen », for a first
// Moyen (maquettes 04, 05, 08, 13).
const availableFixture = [
	{
		id: 'asset-1',
		name: 'Bénévoles col',
		assetTypeName: 'À pied',
		assetTypeIcon: 'Users' as const,
		crewNames: ['Karim', 'Léa', 'Inès'],
		statusColor: '#16a34a',
		statusLabel: null,
		statusCode: 'available' as const,
	},
	{
		id: 'asset-2',
		name: 'VTT 2',
		assetTypeName: 'VTT',
		assetTypeIcon: 'Bike' as const,
		crewNames: ['Inès'],
		statusColor: '#2563eb',
		statusLabel: null,
		statusCode: 'en_route' as const,
	},
]
let mockAvailableData = availableFixture
const mockListFn = jest.fn(async () => mockAvailableData)
const mockChangeMine = jest.fn(
	async (_input: { operationId: string; assetId: string }) => undefined,
)

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listAvailableAssetsForChange: {
				queryOptions: () => ({ queryKey: ['listAvailableAssetsForChange'], queryFn: mockListFn }),
			},
			changeMine: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockChangeMine,
				}),
			},
			myCurrent: { queryKey: () => ['myCurrent'] },
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

beforeEach(() => {
	mockAvailableData = availableFixture
	mockChangeMine.mockClear()
	mockListFn.mockClear()
})

afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	__resetLiaisonForTests()
})

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

async function renderSheet(onClose = jest.fn(), scheme?: 'dark') {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	await act(() => {
		activeRenderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						createElement(ChangeAssetSheet, {
							visible: true,
							operationId: 'op-1',
							onClose,
							mode: 'choose',
						}),
					),
				),
			),
		)
	})
	await flush()
	return activeRenderer as unknown as TestRenderer.ReactTestRenderer
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Text).map((node) => node.props.children)

function button(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find(
			(el) =>
				el.props.accessibilityLabel === label ||
				el.findAllByType(Text).some((node) => node.props.children === label),
		)
}

async function press(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const target = button(renderer, label)
	if (!target) throw new Error(`no button « ${label} »`)
	await act(async () => target.props.onPress())
	await flush()
}

describe('ChangeAssetSheet, mode « choose »', () => {
	it('lists each Moyen with its Type, status and two crew names at most', async () => {
		const renderer = await renderSheet()
		expect(texts(renderer)).toEqual(
			expect.arrayContaining(['Choisir un Moyen', 'Bénévoles col', 'À pied', 'Karim, Léa +1']),
		)
		expect(texts(renderer)).toContain('Disponible')
	})

	it('confirms « Rejoindre VTT 2 ? » with its Type and crew, then joins and closes', async () => {
		const onClose = jest.fn()
		const renderer = await renderSheet(onClose)
		await press(renderer, 'Choisir le Moyen « VTT 2 »')
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Rejoindre VTT 2 ?', 'VTT, avec Inès']))
		expect(mockChangeMine).not.toHaveBeenCalled()

		await press(renderer, 'Rejoindre')
		expect(mockChangeMine.mock.calls[0]?.[0]).toEqual({ operationId: 'op-1', assetId: 'asset-2' })
		expect(onClose).toHaveBeenCalled()
	})

	it('says « Pas de réseau » without calling the server when the Liaison is lost', async () => {
		recordTransport(false)
		const renderer = await renderSheet()
		await press(renderer, 'Choisir le Moyen « VTT 2 »')
		await press(renderer, 'Rejoindre')
		expect(mockChangeMine).not.toHaveBeenCalled()
		expect(texts(renderer)).toContain('Pas de réseau. Réessayez plus tard.')
	})

	it('offers another Moyen, from the list read again, when the server refuses this one', async () => {
		mockChangeMine.mockImplementationOnce(async () => {
			throw { message: 'Asset is not available', data: { httpStatus: 400, code: 'BAD_REQUEST' } }
		})
		const renderer = await renderSheet()
		await press(renderer, 'Choisir le Moyen « VTT 2 »')
		await press(renderer, 'Rejoindre')
		expect(texts(renderer)).toContain('VTT 2 n’est plus disponible.')
		expect(button(renderer, 'Rejoindre')).toBeUndefined()

		mockAvailableData = [availableFixture[0]]
		await press(renderer, 'Choisir un autre Moyen')
		expect(mockListFn).toHaveBeenCalledTimes(2)
		expect(texts(renderer)).toContain('Bénévoles col')
		expect(texts(renderer)).not.toContain('VTT 2')
	})

	it('says « Pas de réseau » instead of « Aucun Moyen disponible. » when the list never loaded', async () => {
		mockListFn.mockImplementationOnce(async () => {
			throw new TypeError('Network request failed')
		})
		const renderer = await renderSheet()
		expect(texts(renderer)).toContain('Pas de réseau. Réessayez plus tard.')
		expect(texts(renderer)).not.toContain('Aucun Moyen disponible.')
	})

	it('says « Aucun Moyen disponible. » when the list is empty', async () => {
		mockAvailableData = []
		const renderer = await renderSheet()
		expect(texts(renderer)).toContain('Aucun Moyen disponible.')
	})
})

describe('ChangeAssetSheet, mode « choose », dark theme', () => {
	it('paints the list, the confirmation and the refusal only in dark colors', async () => {
		mockChangeMine.mockImplementationOnce(async () => {
			throw { message: 'Asset is not available', data: { httpStatus: 400, code: 'BAD_REQUEST' } }
		})
		const renderer = await renderSheet(jest.fn(), 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await press(renderer, 'Choisir le Moyen « VTT 2 »')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await press(renderer, 'Rejoindre')
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
