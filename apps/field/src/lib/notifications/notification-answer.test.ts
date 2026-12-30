import { type AnswerDeps, answerFromNotification, outcomeTextKey } from './notification-answer'

const reply = {
	messageId: 'm1',
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}
const messageData = { operationId: 'op-2', logEntryId: 'l1', reply, input: '  On arrive  ' }
const destinationData = { operationId: 'op-2', logEntryId: 'l2', dispatchId: 'd1' }

function deps(overrides: Partial<AnswerDeps> = {}) {
	return {
		isSignedIn: jest.fn(async () => true),
		queueAndSend: jest.fn(async (): Promise<boolean | 'refused'> => true),
		show: jest.fn(async () => undefined),
		now: () => 1000,
		...overrides,
	}
}

describe('answerFromNotification', () => {
	it('sends « Répondre » in the fil of the Message, quoting it, in its Operation', async () => {
		const d = deps()
		expect(await answerFromNotification('reply', messageData, d)).toBe('sent')
		expect(d.queueAndSend).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'message-send',
				operationId: 'op-2',
				targetType: 'asset',
				targetAssetId: 'asset-1',
				text: 'On arrive',
				replyToMessageId: 'm1',
				createdAt: 1000,
			}),
		)
		expect(d.show).toHaveBeenCalledWith('sent', 'reply', messageData)
	})

	it('acknowledges the dispatch of the notification on « Accepter »', async () => {
		const d = deps()
		await answerFromNotification('accept', destinationData, d)
		expect(d.queueAndSend).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-acknowledge',
				poiAssignmentId: 'd1',
				operationId: 'op-2',
			}),
		)
	})

	// Never « envoyée » before the server agreed.
	it('says it will leave with the network while the outbox keeps it', async () => {
		const d = deps({ queueAndSend: jest.fn(async () => false) })
		expect(await answerFromNotification('reply', messageData, d)).toBe('queued')
		expect(outcomeTextKey('queued', 'reply')).toBe('field.notifications.answer.queued')
	})

	it('tells a signed-out person instead of queuing under nobody', async () => {
		const d = deps({ isSignedIn: jest.fn(async () => false) })
		expect(await answerFromNotification('accept', destinationData, d)).toBe('signed-out')
		expect(d.queueAndSend).not.toHaveBeenCalled()
		expect(d.show).toHaveBeenCalledWith('signed-out', 'accept', destinationData)
	})

	it('refuses « Répondre » in a fil the person may not write in', async () => {
		const d = deps()
		const { reply: _r, ...noFil } = messageData
		expect(await answerFromNotification('reply', noFil, d)).toBe('cannot-reply')
		expect(d.queueAndSend).not.toHaveBeenCalled()
	})

	// A notification shown before its content came (closed iPhone app) carries no fil.
	it('asks the server for the fil when the notification has none', async () => {
		const { reply: _r, ...noFil } = messageData
		const fetched = deps({ fetchReplyTarget: jest.fn(async () => reply) })
		expect(await answerFromNotification('reply', noFil, fetched)).toBe('sent')
		expect(fetched.fetchReplyTarget).toHaveBeenCalledWith('l1')
		const denied = deps({ fetchReplyTarget: jest.fn(async () => null) })
		expect(await answerFromNotification('reply', noFil, denied)).toBe('cannot-reply')
		const offline = deps({
			fetchReplyTarget: jest.fn(async () => Promise.reject(new Error('offline'))),
		})
		expect(await answerFromNotification('reply', noFil, offline)).toBe('not-sendable')
		expect(offline.queueAndSend).not.toHaveBeenCalled()
	})

	it('sends nothing for an empty reply', async () => {
		const d = deps()
		expect(await answerFromNotification('reply', { ...messageData, input: '  ' }, d)).toBe(
			'not-sendable',
		)
		expect(d.queueAndSend).not.toHaveBeenCalled()
	})

	it('says the destination changed when the server refuses the acknowledgement', async () => {
		const d = deps({ queueAndSend: jest.fn(async () => 'refused' as const) })
		expect(await answerFromNotification('accept', destinationData, d)).toBe('refused')
		expect(outcomeTextKey('refused', 'accept')).toBe(
			'field.notifications.answer.destinationChanged',
		)
	})
})
