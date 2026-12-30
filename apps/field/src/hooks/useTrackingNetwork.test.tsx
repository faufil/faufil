import { createElement } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

let mockNetworkListener: ((state: { online: boolean }) => void) | null = null
const mockReadConnectivity = jest.fn(async (..._args: unknown[]) => ({ online: true }))
jest.mock('../lib/connectivity', () => ({
	onConnectivityChange: (listener: (state: { online: boolean }) => void) => {
		mockNetworkListener = listener
		return () => {}
	},
	readConnectivity: (...args: unknown[]) => mockReadConnectivity(...args),
}))
const mockDistrust = jest.fn()
jest.mock('../lib/notifications/tracking-render', () => ({
	distrustTrackingNotifications: () => mockDistrust(),
}))

import { useTrackingNetwork } from './useTrackingNetwork'

let appStateListener: ((state: AppStateStatus) => void) | null = null
beforeEach(() => {
	jest.clearAllMocks()
	jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
		appStateListener = listener as (state: AppStateStatus) => void
		return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>
	})
})

function mount() {
	const seen: { online: boolean | null; resumed: number }[] = []
	function Probe() {
		seen.push(useTrackingNetwork())
		return null
	}
	act(() => {
		TestRenderer.create(createElement(Probe))
	})
	return seen
}

describe('useTrackingNetwork', () => {
	it('follows NetInfo', () => {
		const seen = mount()
		act(() => mockNetworkListener?.({ online: false }))
		expect(seen.at(-1)).toEqual({ online: false, resumed: 0 })
	})

	it('back in the foreground: asks Android again and asks for a render that trusts nothing', async () => {
		const seen = mount()
		act(() => mockNetworkListener?.({ online: false }))
		await act(async () => appStateListener?.('active'))
		expect(mockReadConnectivity).toHaveBeenCalledWith({ refresh: true })
		expect(mockDistrust).toHaveBeenCalledTimes(1)
		expect(seen.at(-1)).toEqual({ online: true, resumed: 1 })
	})

	it('going to the background does nothing', async () => {
		mount()
		await act(async () => appStateListener?.('background'))
		expect(mockReadConnectivity).not.toHaveBeenCalled()
		expect(mockDistrust).not.toHaveBeenCalled()
	})
})
