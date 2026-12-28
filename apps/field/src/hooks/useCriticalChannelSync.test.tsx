import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockEnsure = jest.fn((_t: unknown) => Promise.resolve())
const mockState = jest.fn()
const mockLoad = jest.fn()
const mockRegister = jest.fn((_input: unknown) => Promise.resolve())
let mockActive = true

jest.mock('../lib/notifications', () => ({
	ensureFamilyNotificationChannels: (t: unknown) => mockEnsure(t),
	getCriticalAlertState: () => mockState(),
}))
jest.mock('../lib/notifications/device-address', () => ({ loadPushRegistration: () => mockLoad() }))
const mockClient = { device: { register: { mutate: (input: unknown) => mockRegister(input) } } }
jest.mock('../lib/trpc', () => ({ useTRPCClient: () => mockClient }))
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockActive }))
const mockTranslate = (key: string) => key
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockTranslate }) }))

import { useCriticalChannelSync } from './useCriticalChannelSync'

function Probe(_props: { tick: number }) {
	useCriticalChannelSync()
	return null
}

describe('useCriticalChannelSync', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockActive = true
		mockLoad.mockResolvedValue({ channel: 'UNIFIEDPUSH', address: 'https://push/x' })
	})

	it('repairs the channel on start and tells the server when the grant changes', async () => {
		mockState.mockResolvedValue('denied')
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(createElement(Probe, { tick: 0 }))
		})
		expect(mockEnsure).toHaveBeenCalledTimes(1)
		expect(mockRegister).toHaveBeenLastCalledWith(
			expect.objectContaining({ address: 'https://push/x', criticalGranted: false }),
		)

		// Off to the system settings and back.
		mockActive = false
		await act(async () => renderer.update(createElement(Probe, { tick: 1 })))
		mockState.mockResolvedValue('granted')
		mockActive = true
		await act(async () => renderer.update(createElement(Probe, { tick: 2 })))

		expect(mockRegister).toHaveBeenCalledTimes(2)
		expect(mockRegister).toHaveBeenLastCalledWith(
			expect.objectContaining({ criticalGranted: true }),
		)
	})

	it('registers nothing before the device has an address', async () => {
		mockState.mockResolvedValue('granted')
		mockLoad.mockResolvedValue(null)
		await act(async () => {
			TestRenderer.create(createElement(Probe, { tick: 0 }))
		})
		expect(mockRegister).not.toHaveBeenCalled()
	})
})
