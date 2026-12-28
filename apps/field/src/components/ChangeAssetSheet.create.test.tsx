import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet, TextInput, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { ChangeAssetSheet } from './ChangeAssetSheet'
import { Text } from './Text'

// « Créer mon Moyen » in the « Choisir un Moyen » sheet (maquettes 04, 06 to 08, 13).
const availableFixture = [
	{
		id: 'asset-1',
		name: 'Bénévoles col',
		assetTypeName: 'À pied',
		assetTypeIcon: 'Users' as const,
		crewNames: ['Karim'],
		statusColor: '#16a34a',
		statusLabel: null,
		statusCode: 'available' as const,
	},
]
const typesFixture = [
	{ id: 'type-bike', name: 'VTT', icon: 'Bike' as const, profile: 'vehicle' as const },
	{ id: 'type-foot', name: 'À pied', icon: 'Footprints' as const, profile: 'pedestrian' as const },
]
let mockAvailableData: typeof availableFixture = availableFixture
const mockListFn = jest.fn(async () => mockAvailableData)
const mockTypesFn = jest.fn(async () => typesFixture)
const mockCreateMine = jest.fn(
	async (_input: { operationId: string; name: string; assetTypeId: string }) => undefined,
)

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'user-me', name: 'Camille' } } }),
}))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listAvailableAssetsForChange: {
				queryOptions: () => ({ queryKey: ['listAvailableAssetsForChange'], queryFn: mockListFn }),
			},
			changeMine: { mutationOptions: (opts?: object) => ({ ...opts, mutationFn: jest.fn() }) },
			createMine: {
				mutationOptions: (opts?: object) => ({ ...opts, mutationFn: mockCreateMine }),
			},
			myCurrent: { queryKey: () => ['myCurrent'] },
		},
		assetType: {
			list: { queryOptions: () => ({ queryKey: ['assetTypes'], queryFn: mockTypesFn }) },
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
	mockCreateMine.mockClear()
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

async function typeName(renderer: TestRenderer.ReactTestRenderer, value: string) {
	const input = renderer.root.findAllByType(TextInput)[0]
	await act(async () => input?.props.onChangeText(value))
}

const nameValue = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(TextInput)[0]?.props.value

describe('ChangeAssetSheet, « Créer mon Moyen »', () => {
	it('offers « Créer mon Moyen » in grey under the list, in green when the list is empty', async () => {
		const background = (renderer: TestRenderer.ReactTestRenderer, label: string) =>
			StyleSheet.flatten(button(renderer, label)?.props.style)?.backgroundColor
		const renderer = await renderSheet()
		const grey = background(renderer, 'Créer mon Moyen')
		await press(renderer, 'Créer mon Moyen')
		const green = background(renderer, 'Créer')
		expect(grey).not.toBe(green)
		await act(() => activeRenderer?.unmount())

		mockAvailableData = []
		const empty = await renderSheet()
		expect(texts(empty)).toContain('Aucun Moyen disponible.')
		expect(background(empty, 'Créer mon Moyen')).toBe(green)
	})

	it('prefills the name, starts on the pedestrian Type, and creates the Moyen', async () => {
		const onClose = jest.fn()
		const renderer = await renderSheet(onClose)
		await press(renderer, 'Créer mon Moyen')
		expect(nameValue(renderer)).toBe('Camille')
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Créer mon Moyen', 'Nom', 'À pied']))

		await typeName(renderer, ' VTT Camille ')
		await press(renderer, 'Créer')
		expect(mockCreateMine.mock.calls[0]?.[0]).toEqual({
			operationId: 'op-1',
			name: 'VTT Camille',
			assetTypeId: 'type-foot',
		})
		expect(onClose).toHaveBeenCalled()
	})

	it('picks another Type from the list, then comes back to the form', async () => {
		const renderer = await renderSheet()
		await press(renderer, 'Créer mon Moyen')
		await typeName(renderer, 'Mon VTT')
		await press(renderer, 'Type, À pied')
		expect(texts(renderer)).toEqual(expect.arrayContaining(['Type', 'VTT', 'À pied']))

		await press(renderer, 'Choisir le Type « VTT »')
		expect(nameValue(renderer)).toBe('Mon VTT')
		await press(renderer, 'Créer')
		expect(mockCreateMine.mock.calls[0]?.[0]).toMatchObject({ assetTypeId: 'type-bike' })
	})

	it('does not send an empty name', async () => {
		const renderer = await renderSheet()
		await press(renderer, 'Créer mon Moyen')
		await typeName(renderer, '   ')
		expect(button(renderer, 'Créer')?.props.disabled).toBe(true)
	})

	it('keeps what was typed and says so when the server refuses', async () => {
		mockCreateMine.mockImplementationOnce(async () => {
			throw {
				message: 'Already assigned to an Asset',
				data: { httpStatus: 400, code: 'BAD_REQUEST' },
			}
		})
		const onClose = jest.fn()
		const renderer = await renderSheet(onClose)
		await press(renderer, 'Créer mon Moyen')
		await typeName(renderer, 'Camille 2')
		await press(renderer, 'Créer')
		expect(texts(renderer)).toContain('Le Moyen n’a pas pu être créé. Réessayez.')
		expect(nameValue(renderer)).toBe('Camille 2')
		expect(onClose).not.toHaveBeenCalled()
	})

	it('says « Pas de réseau » without calling the server when the Liaison is lost', async () => {
		recordTransport(false)
		const renderer = await renderSheet()
		await press(renderer, 'Créer mon Moyen')
		await press(renderer, 'Créer')
		expect(mockCreateMine).not.toHaveBeenCalled()
		expect(texts(renderer)).toContain('Pas de réseau. Réessayez plus tard.')
	})

	it('goes back to the list with the arrow', async () => {
		const renderer = await renderSheet()
		await press(renderer, 'Créer mon Moyen')
		await press(renderer, 'Retour')
		expect(texts(renderer)).toContain('Bénévoles col')
	})

	it('paints the form and the Type list only in dark colors', async () => {
		const renderer = await renderSheet(jest.fn(), 'dark')
		await press(renderer, 'Créer mon Moyen')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await press(renderer, 'Type, À pied')
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
