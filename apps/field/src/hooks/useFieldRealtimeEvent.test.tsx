import TestRenderer, { act } from 'react-test-renderer'

// The hook's own plumbing test — everything else (each screen's exact
// filter-by-`event.type`-then-invalidate logic) is already covered by that
// screen's own test file, unchanged in intent from before this ticket. This
// file only proves the shared bit those all now depend on: one mounted
// `useSubscription` fanning its `onData` out to every currently-registered
// `useFieldRealtimeEvent` listener, and cleanly forgetting a listener once its
// component unmounts.

let capturedOnData: ((event: unknown) => void) | undefined
let capturedOnError: ((error: unknown) => void) | undefined

// Same "mock the whole module" convention every per-screen test file already
// used for this exact hook before this ticket — `FieldRealtimeProvider` is the
// one and only real caller left, and this file is what actually exercises it.
jest.mock('@trpc/tanstack-react-query', () => ({
	useSubscription: (options: {
		onData?: (event: unknown) => void
		onError?: (error: unknown) => void
	}) => {
		capturedOnData = options.onData
		capturedOnError = options.onError
		return undefined
	},
}))

const mockRecordSessionRevoked = jest.fn()
jest.mock('../lib/session-revocation-store', () => ({
	recordSessionRevoked: () => mockRecordSessionRevoked(),
}))

jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => true }))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		realtime: {
			subscribeField: {
				// The real `subscriptionOptions(input, opts)` returns a react-query
				// options object built from `opts` — this only needs to forward
				// `opts` itself so `FieldRealtimeProvider`'s `useSubscription` call
				// above receives the `onData` it passed in.
				subscriptionOptions: (_input: unknown, opts: unknown) => opts,
			},
		},
	}),
}))

import { FieldRealtimeProvider, useFieldRealtimeEvent } from './useFieldRealtimeEvent'

function Listener({ onEvent }: { onEvent: (event: unknown) => void }) {
	useFieldRealtimeEvent(onEvent)
	return null
}

beforeEach(() => {
	capturedOnData = undefined
})

describe('FieldRealtimeProvider / useFieldRealtimeEvent', () => {
	it('fans a single event out to every currently-registered listener', async () => {
		const listenerA = jest.fn()
		const listenerB = jest.fn()
		await act(async () => {
			TestRenderer.create(
				<FieldRealtimeProvider operationId="op-1">
					<Listener onEvent={listenerA} />
					<Listener onEvent={listenerB} />
				</FieldRealtimeProvider>,
			)
		})

		const event = { type: 'poi.created', id: 'poi-1', operationId: 'op-1' }
		await act(async () => {
			capturedOnData?.(event)
		})

		expect(listenerA).toHaveBeenCalledWith(event)
		expect(listenerB).toHaveBeenCalledWith(event)
	})

	it('stops calling a listener once its component unmounts', async () => {
		const listener = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				<FieldRealtimeProvider operationId="op-1">
					<Listener onEvent={listener} />
				</FieldRealtimeProvider>,
			)
		})

		await act(async () => {
			renderer.update(<FieldRealtimeProvider operationId="op-1">{null}</FieldRealtimeProvider>)
		})

		await act(async () => {
			capturedOnData?.({ type: 'poi.created', id: 'poi-1', operationId: 'op-1' })
		})
		expect(listener).not.toHaveBeenCalled()
	})

	it('always calls the latest onEvent passed in, without needing to be memoized', async () => {
		const firstOnEvent = jest.fn()
		const secondOnEvent = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(
				<FieldRealtimeProvider operationId="op-1">
					<Listener onEvent={firstOnEvent} />
				</FieldRealtimeProvider>,
			)
		})

		await act(async () => {
			renderer.update(
				<FieldRealtimeProvider operationId="op-1">
					<Listener onEvent={secondOnEvent} />
				</FieldRealtimeProvider>,
			)
		})

		const event = { type: 'poi.created', id: 'poi-1', operationId: 'op-1' }
		await act(async () => {
			capturedOnData?.(event)
		})

		expect(firstOnEvent).not.toHaveBeenCalled()
		expect(secondOnEvent).toHaveBeenCalledWith(event)
	})

	it('silently no-ops outside a FieldRealtimeProvider — never throws', async () => {
		const listener = jest.fn()
		await act(async () => {
			TestRenderer.create(<Listener onEvent={listener} />)
		})
		expect(listener).not.toHaveBeenCalled()
	})

	// The server ends the stream once access is gone.
	it('leaves the Operation on FORBIDDEN and runs the wipe on SESSION_REVOKED', async () => {
		const onLeftOperation = jest.fn()
		await act(async () => {
			TestRenderer.create(
				<FieldRealtimeProvider operationId="op-1" onLeftOperation={onLeftOperation}>
					{null}
				</FieldRealtimeProvider>,
			)
		})
		capturedOnError?.({ data: { code: 'FORBIDDEN' } })
		expect(onLeftOperation).toHaveBeenCalledTimes(1)
		expect(mockRecordSessionRevoked).not.toHaveBeenCalled()

		capturedOnError?.({ data: { code: 'UNAUTHORIZED', sessionRevokedCode: 'SESSION_REVOKED' } })
		expect(mockRecordSessionRevoked).toHaveBeenCalledTimes(1)
		expect(onLeftOperation).toHaveBeenCalledTimes(1)
	})
})
