import TestRenderer, { act } from 'react-test-renderer'

let mockInitialData: Record<string, unknown> | undefined
const mockPressListeners: Array<(data: Record<string, unknown> | undefined) => void> = []
const mockDismiss = jest.fn(async (_operationId: string) => undefined)

jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		getInitialNotificationData: () => Promise.resolve(mockInitialData),
		onNotificationPress: (listener: (data: Record<string, unknown> | undefined) => void) => {
			mockPressListeners.push(listener)
			return () => {}
		},
	},
}))
jest.mock('../lib/notifications/operation-opened-io', () => ({
	dismissOperationOpened: (operationId: string) => mockDismiss(operationId),
}))

import { useOperationOpenedNotification } from './useOperationOpenedNotification'

function Probe({ operationId, open }: { operationId: string | null; open: (id: string) => void }) {
	useOperationOpenedNotification(operationId, open)
	return null
}

async function render(operationId: string | null) {
	const open = jest.fn()
	await act(async () => {
		TestRenderer.create(<Probe operationId={operationId} open={open} />)
	})
	return open
}

const press = (data: Record<string, unknown>) =>
	act(async () => {
		for (const listener of mockPressListeners) listener(data)
	})

beforeEach(() => {
	mockInitialData = undefined
	mockPressListeners.length = 0
	mockDismiss.mockClear()
})

describe('useOperationOpenedNotification', () => {
	it('opens the Operation of the notification that launched the app', async () => {
		mockInitialData = { code: 'OPERATION_OPENED', operationId: 'op-2', action: 'open' }
		const open = await render(null)
		expect(open).toHaveBeenCalledWith('op-2')
	})

	it('opens it over another Operation on screen, and stays put on the same one', async () => {
		const open = await render('op-1')
		await press({ code: 'OPERATION_OPENED', operationId: 'op-1' })
		expect(open).not.toHaveBeenCalled()
		await press({ code: 'OPERATION_OPENED', operationId: 'op-2' })
		expect(open).toHaveBeenCalledWith('op-2')
	})

	it('leaves every other notification to the tab navigation', async () => {
		const open = await render('op-1')
		await press({ code: 'MESSAGE_SENT', operationId: 'op-2', target: 'Messages' })
		expect(open).not.toHaveBeenCalled()
	})

	it('takes the notification away once the person is in the Operation', async () => {
		await render('op-1')
		expect(mockDismiss).toHaveBeenCalledWith('op-1')
	})

	it('takes nothing away from the list of Operations', async () => {
		await render(null)
		expect(mockDismiss).not.toHaveBeenCalled()
	})
})
