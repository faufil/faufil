import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { useResponderAlerts } from './useResponderAlerts'

let mockResponse: { canRespond: boolean; alerts: unknown[] } = { canRespond: false, alerts: [] }

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		alert: {
			listForResponder: {
				queryOptions: (_input: unknown, opts: object) => ({
					...opts,
					queryKey: ['listForResponder'],
					queryFn: () => Promise.resolve(mockResponse),
				}),
			},
		},
	}),
}))
jest.mock('./useFieldRealtimeEvent', () => ({ useFieldRealtimeEvent: () => {} }))
jest.mock('./useResponderSoloOutings', () => ({ useResponderSoloOutings: () => [] }))

function Probe() {
	useResponderAlerts('op-1')
	return null
}

// The background flag the mounted query ends up with, once its first answer is in.
async function backgroundFlagAfterFirstAnswer(): Promise<unknown> {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)),
		)
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
	await act(async () => {
		renderer.update(
			createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)),
		)
	})
	const query = queryClient.getQueryCache().find({ queryKey: ['listForResponder'] })
	const flag = query?.observers[0]?.options.refetchIntervalInBackground
	renderer.unmount()
	return flag
}

describe('useResponderAlerts background poll', () => {
	it('keeps polling in the background for a phone that may respond', async () => {
		mockResponse = { canRespond: true, alerts: [] }
		expect(await backgroundFlagAfterFirstAnswer()).toBe(true)
	})

	it('does not poll in the background for a plain crew member', async () => {
		mockResponse = { canRespond: false, alerts: [] }
		expect(await backgroundFlagAfterFirstAnswer()).toBe(false)
	})
})
