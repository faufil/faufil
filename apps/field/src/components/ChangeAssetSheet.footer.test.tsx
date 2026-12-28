import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { ScrollView, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests } from '../lib/liaison-store'
import { ChangeAssetSheet } from './ChangeAssetSheet'
import { Text } from './Text'

// With a long list, « Créer mon Moyen » used to sit under it, off screen.
const mockManyAssets = Array.from({ length: 30 }, (_, index) => ({
	id: `asset-${index}`,
	name: `Moyen ${index}`,
	assetTypeName: 'À pied',
	assetTypeIcon: 'Users' as const,
	crewNames: [],
	statusColor: '#16a34a',
	statusLabel: null,
	statusCode: 'available' as const,
}))

jest.mock('../hooks/useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'user-me', name: 'Camille' } } }),
}))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		assignment: {
			listAvailableAssetsForChange: {
				queryOptions: () => ({
					queryKey: ['listAvailableAssetsForChange'],
					queryFn: async () => mockManyAssets,
				}),
			},
			changeMine: { mutationOptions: (opts?: object) => ({ ...opts, mutationFn: jest.fn() }) },
			createMine: { mutationOptions: (opts?: object) => ({ ...opts, mutationFn: jest.fn() }) },
			myCurrent: { queryKey: () => ['myCurrent'] },
		},
		assetType: {
			list: { queryOptions: () => ({ queryKey: ['assetTypes'], queryFn: async () => [] }) },
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	__resetLiaisonForTests()
})

const hasLabel = (node: TestRenderer.ReactTestInstance, label: string) =>
	node.findAllByType(Text).some((text) => text.props.children === label)

it('keeps « Créer mon Moyen » out of the scrolling list, with 30 Moyens', async () => {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	await act(() => {
		activeRenderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(ChangeAssetSheet, {
						visible: true,
						operationId: 'op-1',
						onClose: jest.fn(),
						mode: 'choose',
					}),
				),
			),
		)
	})
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
	const root = (activeRenderer as unknown as TestRenderer.ReactTestRenderer).root

	const list = root.findByType(ScrollView)
	expect(hasLabel(list, 'Moyen 29')).toBe(true)
	expect(root.findAllByType(TouchableOpacity).some((el) => hasLabel(el, 'Créer mon Moyen'))).toBe(
		true,
	)
	expect(hasLabel(list, 'Créer mon Moyen')).toBe(false)
})
