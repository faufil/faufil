import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'

const callOrder: Array<string> = []

const mockDrainOutboxOnce = jest.fn()
jest.mock('../lib/outbox-drain-once', () => ({
	drainOutboxOnce: (...args: unknown[]) => {
		callOrder.push('drain')
		return mockDrainOutboxOnce(...args)
	},
}))

const mockStopPositionTracking = jest.fn()
jest.mock('../lib/stop-tracking', () => ({
	stopPositionTracking: (...args: unknown[]) => {
		callOrder.push('stopTracking')
		return mockStopPositionTracking(...args)
	},
}))

const mockSignOutWithDeregister = jest.fn()
jest.mock('../lib/sign-out', () => ({
	signOutWithDeregister: (...args: unknown[]) => {
		callOrder.push('signOutWithDeregister')
		return mockSignOutWithDeregister(...args)
	},
}))

const mockPerformLocalWipe = jest.fn()
jest.mock('../lib/perform-local-wipe', () => ({
	performLocalWipe: (...args: unknown[]) => {
		callOrder.push('performLocalWipe')
		return mockPerformLocalWipe(...args)
	},
}))

const mockSignOut = jest.fn()
jest.mock('../lib/auth-client', () => ({
	signOut: (...args: unknown[]) => mockSignOut(...args),
	useAuthClient: () => ({ mock: 'authClient' }),
}))

const mockLoadPushRegistration = jest.fn()
const mockClearPushRegistration = jest.fn()
jest.mock('../lib/notifications/device-address', () => ({
	loadPushRegistration: (...args: unknown[]) => mockLoadPushRegistration(...args),
	clearPushRegistration: (...args: unknown[]) => mockClearPushRegistration(...args),
}))

const mockDeregisterMutate = jest.fn()
jest.mock('../lib/trpc', () => ({
	useTRPCClient: () => ({ device: { deregister: { mutate: mockDeregisterMutate } } }),
}))

import { __resetSignOutResidueForTests, consumeSignOutResidue } from '../lib/sign-out-residue-store'
import { useSignOut } from './useSignOut'

let hookResult: () => Promise<void>

function Probe() {
	hookResult = useSignOut()
	return null
}

async function renderProbe(queryClient: QueryClient) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<QueryClientProvider client={queryClient}>
				<Probe />
			</QueryClientProvider>,
		)
	})
	return renderer
}

beforeEach(() => {
	jest.clearAllMocks()
	callOrder.length = 0
	mockDrainOutboxOnce.mockResolvedValue({ drained: 0, remaining: 0 })
	mockStopPositionTracking.mockResolvedValue(undefined)
	mockSignOutWithDeregister.mockResolvedValue(undefined)
	mockPerformLocalWipe.mockResolvedValue(undefined)
	__resetSignOutResidueForTests()
})

describe('useSignOut', () => {
	it('drains the outbox, stops tracking, signs out, then wipes local data — in that order', async () => {
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await hookResult()

		expect(callOrder).toEqual([
			'drain',
			'stopTracking',
			'signOutWithDeregister',
			'performLocalWipe',
		])
	})

	it('drains the outbox while the session is still alive — before signOutWithDeregister destroys it', async () => {
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await hookResult()

		const drainIndex = callOrder.indexOf('drain')
		const signOutIndex = callOrder.indexOf('signOutWithDeregister')
		expect(drainIndex).toBeLessThan(signOutIndex)
	})

	it('tolerates a failed drain — sign-out must complete even if nothing could be flushed', async () => {
		mockDrainOutboxOnce.mockRejectedValue(new Error('network down'))
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await expect(hookResult()).resolves.toBeUndefined()

		expect(mockSignOutWithDeregister).toHaveBeenCalled()
		expect(mockPerformLocalWipe).toHaveBeenCalled()
		warn.mockRestore()
	})

	it('clears the in-memory query cache before wiping the persisted one', async () => {
		const queryClient = new QueryClient()
		const clearSpy = jest.spyOn(queryClient, 'clear')
		await renderProbe(queryClient)

		await hookResult()

		expect(clearSpy).toHaveBeenCalled()
		const clearOrder = clearSpy.mock.invocationCallOrder[0]
		const wipeOrder = mockPerformLocalWipe.mock.invocationCallOrder[0]
		expect(clearOrder).toBeLessThan(wipeOrder)
	})

	// "annonce le résidu non drainé s'il y en a": the login screen this sign-out
	// leads to reads this store once (useSignOutResidueMessage.ts) to say so.
	it('records undrained outbox entries for the login screen to announce', async () => {
		mockDrainOutboxOnce.mockResolvedValue({ drained: 1, remaining: 2 })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await hookResult()

		expect(consumeSignOutResidue()).toBe(2)
	})

	it('records nothing when the drain finished clean', async () => {
		mockDrainOutboxOnce.mockResolvedValue({ drained: 3, remaining: 0 })
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await hookResult()

		expect(consumeSignOutResidue()).toBeNull()
	})

	it('records nothing when the drain itself failed — there is no reliable count to report', async () => {
		mockDrainOutboxOnce.mockRejectedValue(new Error('network down'))
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
		const queryClient = new QueryClient()
		await renderProbe(queryClient)

		await hookResult()

		expect(consumeSignOutResidue()).toBeNull()
		warn.mockRestore()
	})
})
