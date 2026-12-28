import TestRenderer, { act } from 'react-test-renderer'

const mockPerformLocalWipe = jest.fn()
jest.mock('../lib/perform-local-wipe', () => ({
	performLocalWipe: () => mockPerformLocalWipe(),
}))

import {
	__resetSessionRevocationForTests,
	isSessionRevoked,
	recordSessionRevoked,
} from '../lib/session-revocation-store'
import { useSessionRevocationWipe } from './useSessionRevocationWipe'

let hookResult: ReturnType<typeof useSessionRevocationWipe>

function Probe() {
	hookResult = useSessionRevocationWipe()
	return null
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe />)
	})
	return renderer
}

beforeEach(() => {
	__resetSessionRevocationForTests()
	jest.clearAllMocks()
	mockPerformLocalWipe.mockResolvedValue(undefined)
})

describe('useSessionRevocationWipe', () => {
	it('reports no wipe while the session has not been revoked', async () => {
		await renderProbe()
		expect(hookResult.wiped).toBe(false)
		expect(mockPerformLocalWipe).not.toHaveBeenCalled()
	})

	it('wipes and reports true once the session-revocation store trips', async () => {
		await renderProbe()

		await act(async () => {
			recordSessionRevoked()
			// Let the wipe's own promise chain settle.
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockPerformLocalWipe).toHaveBeenCalledTimes(1)
		expect(hookResult.wiped).toBe(true)
	})

	it('resets the store once the wipe has run, so a later session does not inherit the flag', async () => {
		await renderProbe()

		await act(async () => {
			recordSessionRevoked()
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(isSessionRevoked()).toBe(false)
	})

	it('runs the wipe immediately if the store was already tripped before this hook mounted', async () => {
		recordSessionRevoked()

		await renderProbe()

		expect(mockPerformLocalWipe).toHaveBeenCalledTimes(1)
		expect(hookResult.wiped).toBe(true)
	})

	// The bug this closes: without an explicit clear, `wiped` would stay `true`
	// for the rest of the process once tripped, so a crew member who wipes, logs back
	// in, then later hits an *ordinary* session expiry would wrongly see "your session
	// was revoked" a second time. RootNavigator calls `clear()` the moment a session
	// becomes live again.
	it('clear() lets a later revocation notify and wipe again', async () => {
		await renderProbe()
		await act(async () => {
			recordSessionRevoked()
			await Promise.resolve()
			await Promise.resolve()
		})
		expect(hookResult.wiped).toBe(true)

		act(() => {
			hookResult.clear()
		})
		expect(hookResult.wiped).toBe(false)

		await act(async () => {
			recordSessionRevoked()
			await Promise.resolve()
			await Promise.resolve()
		})
		expect(mockPerformLocalWipe).toHaveBeenCalledTimes(2)
		expect(hookResult.wiped).toBe(true)
	})
})
