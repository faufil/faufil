import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useResponderSoloOutings } from './useResponderSoloOutings'

const mockListSolo = jest.fn(() => Promise.resolve([{ id: 's1' }]))
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		soloOuting: {
			listActive: {
				queryOptions: (_input: unknown, opts: object) => ({
					...opts,
					queryKey: ['soloOuting.listActive'],
					queryFn: mockListSolo,
				}),
			},
		},
	}),
}))
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => {} }))

let shown: unknown[] = []
function Probe({ canRespond }: { canRespond: boolean }) {
	shown = useResponderSoloOutings('op-1', canRespond)
	return null
}

async function mount(canRespond: boolean) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				QueryClientProvider,
				{ client: queryClient },
				createElement(Probe, { canRespond }),
			),
		)
	})
	// The query, then its answer, then the render that shows it.
	for (let i = 0; i < 5; i++) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}
	renderer.unmount()
}

// The Sorties en solo are asked only once the server says this phone may respond (the
// others are refused), every 15 seconds like the Alertes.
describe('useResponderSoloOutings', () => {
	beforeEach(() => mockListSolo.mockClear())

	it('reads them for a phone that may respond', async () => {
		await mount(true)
		expect(mockListSolo).toHaveBeenCalled()
		expect(shown).toEqual([{ id: 's1' }])
	})

	it('never asks for a plain crew member', async () => {
		await mount(false)
		expect(mockListSolo).not.toHaveBeenCalled()
		expect(shown).toEqual([])
	})
})
