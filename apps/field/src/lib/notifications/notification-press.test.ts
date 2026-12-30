const mockKeepSoloPress = jest.fn(async () => undefined)

jest.mock('../solo-press', () => ({
	keepSoloPress: (...args: unknown[]) => mockKeepSoloPress(...(args as [])),
}))
jest.mock('./index', () => ({ familyChannelId: () => 'c', notificationProvider: {} }))
jest.mock('../trpc', () => ({ createFieldTrpcClient: jest.fn() }))
jest.mock('../auth-client', () => ({ getAuthToken: jest.fn(), loadCachedToken: jest.fn() }))

import { clearInAppAction, peekInAppAction, resetInAppActionsForTests } from './in-app-action'
import type { AnswerDeps } from './notification-answer'
import { handleNotificationPress } from './notification-press'

const reply = {
	messageId: 'm1',
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

function deps() {
	return {
		isSignedIn: jest.fn(async () => true),
		queueAndSend: jest.fn(async (): Promise<boolean | 'refused'> => true),
		show: jest.fn(async () => undefined),
	} satisfies AnswerDeps
}

// The handler behind every door: the background handler (app in the background or closed), the
// module-scope listener (app open), and the navigation hook for a cold start.
describe('handleNotificationPress', () => {
	beforeEach(async () => {
		jest.clearAllMocks()
		resetInAppActionsForTests()
		await clearInAppAction()
	})

	it('sends « Répondre » once for two quick presses of the same notification', async () => {
		const d = deps()
		const data = {
			action: 'reply',
			notificationId: 'n1',
			operationId: 'op-1',
			reply,
			input: 'Reçu',
		}
		await handleNotificationPress(data, d)
		await handleNotificationPress(data, d)
		expect(d.queueAndSend).toHaveBeenCalledTimes(1)
	})

	it('sends « Accepter » once for two quick presses', async () => {
		const d = deps()
		const data = { action: 'accept', notificationId: 'n2', operationId: 'op-1', dispatchId: 'd1' }
		await handleNotificationPress(data, d)
		await handleNotificationPress(data, d)
		expect(d.queueAndSend).toHaveBeenCalledTimes(1)
	})

	it.each(['acknowledge', 'map', 'route', 'arrived'])(
		'keeps « %s » for the screen that does it, once',
		async (action) => {
			const d = deps()
			const data = { action, notificationId: 'n3', operationId: 'op-1', alertId: 'a1' }
			await handleNotificationPress(data, d)
			const first = await peekInAppAction()
			expect(first).toMatchObject({ action, operationId: 'op-1', alertId: 'a1' })
			await handleNotificationPress(data, d)
			expect(await peekInAppAction()).toEqual(first)
			expect(d.queueAndSend).not.toHaveBeenCalled()
		},
	)

	it('still takes « Tout va bien » of the Sortie en solo', async () => {
		const data = { action: 'solo-check-in', soloOutingId: 's1', operationId: 'op-1' }
		await handleNotificationPress(data, deps())
		expect(mockKeepSoloPress).toHaveBeenCalledWith(data)
	})

	it('ignores a plain tap', async () => {
		const d = deps()
		await handleNotificationPress({ action: 'default', target: 'Messages' }, d)
		expect(await peekInAppAction()).toBeNull()
		expect(d.queueAndSend).not.toHaveBeenCalled()
	})
})
