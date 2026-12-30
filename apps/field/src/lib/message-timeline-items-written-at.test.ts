import { toSentTimelineItem } from './message-timeline-items'

// The writing time the server kept, carried to the bubble.

describe('toSentTimelineItem, when the message was written', () => {
	const sent = {
		id: 'm1',
		text: 'RAS',
		createdAt: '2026-12-22T10:00:00.000Z',
		urgent: false,
		authorId: 'u2',
		authorName: 'Robert',
		isDescending: false,
		targetType: 'operation',
		replyToMessageId: null,
	}
	const context = {
		selfId: 'me',
		canReply: true,
		channelMessages: [],
		organizationPill: 'Secours du Val',
		labels: {
			self: 'Vous',
			pc: 'Coordinateur',
			deletedAuthor: 'Compte supprimé',
			nameRemoved: 'Nom retiré',
		},
	}

	it('carries the writing time the server kept', () => {
		const item = toSentTimelineItem({ ...sent, writtenAt: '2026-12-22T09:30:00.000Z' }, context)
		expect(item.writtenAt).toEqual(new Date('2026-12-22T09:30:00.000Z'))
	})

	it('has none from an older instance', () => {
		expect(toSentTimelineItem(sent, context).writtenAt).toBeNull()
		expect(toSentTimelineItem({ ...sent, writtenAt: null }, context).writtenAt).toBeNull()
	})
})
