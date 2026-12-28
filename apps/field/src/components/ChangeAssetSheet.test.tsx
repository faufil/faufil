import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import { ChangeAssetSheet } from './ChangeAssetSheet'
import { Text } from './Text'

// The switch is immediate; "Confirmer" checks the Liaison first,
// and a server refusal reads differently from "no Liaison".
const availableFixture = [
	{
		id: 'asset-1',
		name: 'Alpha 1',
		assetTypeName: 'Véhicule léger',
		assetTypeIcon: 'Car' as const,
		crewNames: ['Karim', 'Léa', 'Inès'],
		statusColor: '#16a34a',
		statusLabel: 'En rando', // A customized label wins over the `code`
		statusCode: 'active' as const,
	},
	{
		id: 'asset-2',
		name: 'Alpha 2',
		assetTypeName: 'Véhicule léger',
		assetTypeIcon: 'Car' as const,
		crewNames: [] as string[],
		statusColor: '#f59e0b',
		statusLabel: null, // falls back to the per-locale default for `code`
		statusCode: 'unavailable' as const,
	},
]
let mockAvailableData: typeof availableFixture | undefined = availableFixture
const mockChangeMine = jest.fn(
	async (_input: { operationId: string; assetId: string }) => undefined,
)

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listAvailableAssetsForChange: {
				queryOptions: () => ({
					queryKey: ['listAvailableAssetsForChange'],
					queryFn: () =>
						mockAvailableData === undefined
							? Promise.reject(new Error('never resolves in this test'))
							: Promise.resolve(mockAvailableData),
					initialData: mockAvailableData,
				}),
			},
			changeMine: {
				mutationOptions: (opts?: Record<string, unknown>) => ({
					...(opts ?? {}),
					mutationFn: mockChangeMine,
				}),
			},
			myCurrent: {
				queryKey: () => ['myCurrent'],
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockAvailableData = availableFixture
	mockChangeMine.mockClear()
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeRenderer = null
	__resetLiaisonForTests()
})

async function renderSheet(onClose = jest.fn(), scheme?: ColorScheme) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						createElement(ChangeAssetSheet, { visible: true, operationId: 'op-1', onClose }),
					),
				),
			),
		)
	})
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	activeRenderer = renderer
	return renderer
}

function allTexts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

function findButtonByAccessibilityLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.props.accessibilityLabel === label)
}

// The confirm/cancel buttons carry no accessibilityLabel of their own — found
// by their rendered text instead, same as `allTexts` reads the tree.
function findButtonByText(renderer: TestRenderer.ReactTestRenderer, text: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.findAllByType(Text).some((node) => node.props.children === text))
}

async function selectAsset(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const selectButton = findButtonByAccessibilityLabel(renderer, label)
	await act(async () => {
		selectButton?.props.onPress()
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

describe('ChangeAssetSheet', () => {
	it('lists the available Assets, each with a select button naming it', async () => {
		const renderer = await renderSheet()

		expect(allTexts(renderer)).toContain('Alpha 1')
		expect(allTexts(renderer)).toContain('Alpha 2')
		expect(
			findButtonByAccessibilityLabel(renderer, 'Basculer sur le Moyen « Alpha 1 »'),
		).toBeDefined()
	})

	// The status used to be a bare colour dot: no label, no way for a
	// colour-blind or screen-reader user to tell an available Moyen's state.
	it("shows each available Moyen's resolved status label, not just its colour dot", async () => {
		const renderer = await renderSheet()

		// A customized, non-null label is rendered verbatim.
		expect(allTexts(renderer)).toContain('En rando')
		// A null label falls back to the per-locale default translation for its code.
		expect(allTexts(renderer)).toContain('Indisponible')
	})

	it('selecting an Asset opens a confirmation naming it, before switching', async () => {
		const renderer = await renderSheet()

		await selectAsset(renderer, 'Basculer sur le Moyen « Alpha 1 »')

		expect(allTexts(renderer)).toContain('Basculer sur Alpha 1 ?')
		expect(mockChangeMine).not.toHaveBeenCalled()
	})

	it('confirming switches and closes on success', async () => {
		const onClose = jest.fn()
		const renderer = await renderSheet(onClose)
		await selectAsset(renderer, 'Basculer sur le Moyen « Alpha 1 »')

		const confirm = findButtonByText(renderer, 'Confirmer')
		await act(async () => {
			confirm?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockChangeMine.mock.calls[0]?.[0]).toEqual({
			operationId: 'op-1',
			assetId: 'asset-1',
		})
		expect(onClose).toHaveBeenCalled()
	})
})

// Same freeze this ticket fixed on PendingInvitationsSection: `networkMode:
// 'online'` (react-query's default) used to leave a mutation's `isPending` — and
// therefore the button — stuck forever once fired with no transport. The Liaison is
// checked before ever calling `mutate`.
describe('ChangeAssetSheet offline', () => {
	it('shows a readable message and never calls the mutation when confirming while the Liaison is lost', async () => {
		recordTransport(false)
		const renderer = await renderSheet()
		await selectAsset(renderer, 'Basculer sur le Moyen « Alpha 1 »')

		const confirm = findButtonByText(renderer, 'Confirmer')
		await act(async () => {
			confirm?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(mockChangeMine).not.toHaveBeenCalled()
		expect(allTexts(renderer)).toContain(
			'Aucune connexion au serveur pour l’instant. Réessayez une fois la Liaison rétablie.',
		)
	})

	it('shows a distinct message when the server refuses the switch', async () => {
		mockChangeMine.mockImplementationOnce(async () => {
			throw { data: { httpStatus: 409, code: 'CONFLICT' } }
		})
		const renderer = await renderSheet()
		await selectAsset(renderer, 'Basculer sur le Moyen « Alpha 1 »')

		const confirm = findButtonByText(renderer, 'Confirmer')
		await act(async () => {
			confirm?.props.onPress()
			await new Promise((resolve) => setTimeout(resolve, 0))
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(allTexts(renderer)).toContain('Ce changement n’a pas pu être effectué. Réessayez.')
	})
})

describe('ChangeAssetSheet, dark theme', () => {
	it('paints the list and the confirmation only in dark colors', async () => {
		const renderer = await renderSheet(jest.fn(), 'dark')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
		await selectAsset(renderer, 'Basculer sur le Moyen « Alpha 1 »')
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})
})
