import { toQueuedTimelineItem, toSentTimelineItem } from './message-timeline-items'
import type { MessageSendEntry } from './poi-outbox'

const LABELS = {
	self: 'Vous',
	pc: 'Coordinateur',
	deletedAuthor: 'Compte supprimé',
	nameRemoved: 'Nom retiré',
}

function message(overrides: Partial<Parameters<typeof toSentTimelineItem>[0]> = {}) {
	return {
		id: 'm1',
		text: 'RAS',
		createdAt: '2026-12-22T10:00:00.000Z',
		urgent: false,
		authorId: 'u2',
		authorName: 'Robert',
		isDescending: false,
		targetType: 'operation',
		replyToMessageId: null,
		...overrides,
	}
}

function context(overrides: Partial<Parameters<typeof toSentTimelineItem>[1]> = {}) {
	return {
		selfId: 'me',
		canReply: true,
		channelMessages: [],
		organizationPill: 'Secours du Val',
		labels: LABELS,
		...overrides,
	}
}

describe('toSentTimelineItem', () => {
	it('marks the caller, the Coordinateur and a peer', () => {
		expect(toSentTimelineItem(message({ authorId: 'me' }), context()).senderKind).toBe('self')
		expect(toSentTimelineItem(message({ isDescending: true }), context()).senderKind).toBe('pc')
		expect(toSentTimelineItem(message(), context()).senderKind).toBe('peer')
	})

	it('offers « Répondre » only on a received message, and only when replying is allowed', () => {
		expect(toSentTimelineItem(message(), context()).canReply).toBe(true)
		expect(toSentTimelineItem(message({ authorId: 'me' }), context()).canReply).toBe(false)
		expect(toSentTimelineItem(message(), context({ canReply: false })).canReply).toBe(false)
	})

	it('shows the Organization pill only on an Organization message', () => {
		expect(toSentTimelineItem(message(), context()).organizationPill).toBeNull()
		const toOrg = toSentTimelineItem(message({ targetType: 'organization' }), context())
		expect(toOrg.organizationPill).toBe('Secours du Val')
	})

	it('names a deleted author and carries the quoted message', () => {
		const quoted = message({ id: 'm0', authorId: 'me', text: 'On rentre ?' })
		const reply = message({ authorName: null, replyToMessageId: 'm0' })
		const item = toSentTimelineItem(reply, context({ channelMessages: [quoted, reply] }))
		expect(item.authorName).toBe('Compte supprimé')
		expect(item.quote).toEqual({ author: 'Vous', text: 'On rentre ?' })
	})
})

describe('toQueuedTimelineItem', () => {
	const entry: MessageSendEntry = {
		id: 'q1',
		kind: 'message-send',
		operationId: 'op1',
		targetType: 'operation',
		text: 'En route',
		createdAt: Date.parse('2026-12-22T10:00:00.000Z'),
		status: 'pending',
		attempts: 0,
	}

	it('keeps a pending send without a failure', () => {
		expect(toQueuedTimelineItem(entry)).toMatchObject({
			status: 'pending',
			failureMessageKey: null,
		})
	})

	it('gives a refused send a failure message', () => {
		const item = toQueuedTimelineItem({ ...entry, status: 'failed' })
		expect(item.status).toBe('failed')
		expect(item.failureMessageKey).toEqual(expect.any(String))
	})
})
