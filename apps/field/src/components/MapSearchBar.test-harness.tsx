import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ChosenPlace, MapSearchController } from '../hooks/useMapSearchController'
import type { SearchEntity } from '../lib/map-search-view'
import { MapSearchBar } from './MapSearchBar'

export { MapSearchFab } from './MapSearchBar'

// Shared by MapSearchBar.test.tsx and MapSearchBar.places.test.tsx: a geocoder each
// test answers by hand, the fixtures, and the render helpers. Not named `*.test.tsx` on
// purpose, so Jest doesn't run it as a suite of its own.

export type GeocodeAnswer = { label: string; context?: string; lat: number; lon: number }[]
// Each geocoder call waits here until the test answers it, by query text.
export const mockGeocodeCalls: { query: string; answer: (places: GeocodeAnswer) => void }[] = []
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		geocode: {
			search: {
				queryOptions: (input: { query: string }) => ({
					queryKey: ['geocode', input],
					queryFn: () =>
						new Promise((resolve) =>
							mockGeocodeCalls.push({ query: input.query, answer: resolve }),
						),
				}),
			},
		},
	}),
}))

export const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	mockGeocodeCalls.length = 0
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
})

export const here = { lat: 45.75, lon: 4.85 }
export const secours: SearchEntity = {
	kind: 'poi',
	id: 'poi-1',
	name: 'Poste de secours',
	lat: 45.758,
	lon: 4.85,
	icon: 'Cross',
	color: '#22c55e',
}
export const equipe: SearchEntity = {
	kind: 'moyen',
	id: 'asset-1',
	name: 'Équipe Rhône',
	lat: 45.753,
	lon: 4.85,
	icon: 'Users',
	color: '#e0a800',
}
export const pont: ChosenPlace = {
	item: { name: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 },
	distanceMeters: 1100,
}

export function controller(overrides: Partial<MapSearchController> = {}): MapSearchController {
	return {
		operationId: 'op-1',
		entities: [secours, equipe],
		from: here,
		offline: false,
		canCreatePoi: true,
		open: true,
		chosenPlace: null,
		onOpen: jest.fn(),
		onClose: jest.fn(),
		onSelectEntity: jest.fn(),
		onChoosePlace: jest.fn(),
		onClearPlace: jest.fn(),
		onAddPoiHere: jest.fn(),
		...overrides,
	}
}

export async function renderSearch(search: MapSearchController) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	await act(() => {
		activeRenderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(MapSearchBar, { search, rowTop: 46, rowRight: 100 }),
				),
			),
		)
	})
	const renderer = activeRenderer as TestRenderer.ReactTestRenderer
	return renderer
}

export const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Text).map((node) => node.props.children)

export async function type(renderer: TestRenderer.ReactTestRenderer, text: string) {
	await act(() => renderer.root.findByType(TextInput).props.onChangeText(text))
}

// Past the debounce, so the geocoder is asked.
export async function settleDebounce() {
	await act(() => new Promise((resolve) => setTimeout(resolve, 350)))
}

export async function answer(query: string, places: GeocodeAnswer) {
	const call = mockGeocodeCalls.find((candidate) => candidate.query === query)
	if (!call) throw new Error(`the geocoder was never asked for "${query}"`)
	await act(async () => call.answer(places))
	// react-query hands the answer to its observers on a later tick.
	await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}
