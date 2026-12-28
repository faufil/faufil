import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import {
	type TargetAssetTrip,
	describeTargetPosition,
	useTargetAssetDestination,
} from './useTargetAssetDestination'

const i18n = createI18nInstance('fr')
const t = i18n.t.bind(i18n)

// Read live by `queryFn`, so a refetch can answer or fail.
let mockAnswer: () => Promise<unknown> = () => Promise.resolve(null)

jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => {} }))
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		poiAssignment: {
			myCurrentTargetAsset: {
				queryOptions: () => ({ queryKey: ['target'], queryFn: () => mockAnswer() }),
			},
			listRoutes: {
				queryOptions: () => ({ queryKey: ['routes'], queryFn: () => Promise.resolve([]) }),
			},
		},
	}),
}))

const target = {
	id: 'dispatch-2',
	targetAssetId: 'asset-2',
	targetAssetName: 'VSAV 2',
	lat: 45.76,
	lon: 4.85,
	lastCapturedAt: new Date().toISOString(),
}

let latest: TargetAssetTrip | null = null
function Probe() {
	latest = useTargetAssetDestination('op-1', { lat: 45.75, lon: 4.85 })
	return null
}

describe('describeTargetPosition', () => {
	const now = new Date('2026-12-27T12:00:00Z')
	it('says the age of a recent position', () => {
		jest.useFakeTimers({ now })
		expect(
			describeTargetPosition(
				t,
				{ lastCapturedAt: new Date(now.getTime() - 60_000).toISOString() },
				now,
			),
		).toBe('Position il y a 1 min')
		jest.useRealTimers()
	})

	it('says an old position is old, and a missing one is unknown', () => {
		jest.useFakeTimers({ now })
		const old = { lastCapturedAt: new Date(now.getTime() - 3 * 3600_000).toISOString() }
		expect(describeTargetPosition(t, old, now)).toBe('Position ancienne, il y a 3 h')
		expect(describeTargetPosition(t, { lastCapturedAt: null }, now)).toBe('Position inconnue')
		jest.useRealTimers()
	})
})

describe('useTargetAssetDestination', () => {
	it('keeps the last known destination when the network drops', async () => {
		const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
		mockAnswer = () => Promise.resolve(target)
		let renderer: TestRenderer.ReactTestRenderer | undefined
		await act(async () => {
			renderer = TestRenderer.create(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)),
				),
			)
		})
		await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
		expect(latest?.title).toBe('Rejoindre VSAV 2')

		mockAnswer = () => Promise.reject(new TypeError('Network request failed'))
		await act(async () => {
			await queryClient.refetchQueries({ queryKey: ['target'] })
		})
		await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

		expect(queryClient.getQueryState(['target'])?.status).toBe('error')
		expect(latest?.title).toBe('Rejoindre VSAV 2')
		expect(latest?.distanceLabel).toBe('1,1 km')
		act(() => renderer?.unmount())
	})
})
