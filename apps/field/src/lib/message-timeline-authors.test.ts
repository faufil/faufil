import { type TimelineItem, buildMessageTimeline } from './message-timeline'

const now = new Date(2026, 7, 31, 12, 0)

function message(
	overrides: Partial<Extract<TimelineItem, { kind: 'message' }>> = {},
): TimelineItem {
	return {
		kind: 'message',
		id: 'm-1',
		text: 'Bien reçu',
		createdAt: new Date(2026, 7, 31, 10, 0),
		urgent: false,
		senderKind: 'peer',
		authorName: 'Alpha 2',
		authorImage: null,
		authorContext: null,
		organizationPill: null,
		canReply: true,
		...overrides,
		authorKey: overrides.authorKey ?? overrides.authorName ?? 'Alpha 2',
	}
}

describe('buildMessageTimeline, groups by author', () => {
	// Two people of the Coordination writing in turn: two groups, each signed.
	it('starts a new group when a second Coordination author follows the first', () => {
		const timeline = buildMessageTimeline(
			[
				message({ id: 'a', senderKind: 'pc', authorKey: 'u-claire', authorName: 'Claire Vernet' }),
				message({ id: 'b', senderKind: 'pc', authorKey: 'u-paul', authorName: 'Paul Roux' }),
				message({ id: 'c', senderKind: 'pc', authorKey: 'u-paul', authorName: 'Paul Roux' }),
			],
			now,
		)
		const groups = timeline.filter((item) => item.type === 'group')
		expect(groups.map((group) => group.senderName)).toEqual(['Claire Vernet', 'Paul Roux'])
		expect(groups.map((group) => group.items.length)).toEqual([1, 2])
	})

	it('keeps two people sharing a name in separate groups', () => {
		const timeline = buildMessageTimeline(
			[
				message({ id: 'a', authorKey: 'u-1', authorName: 'Marie' }),
				message({ id: 'b', authorKey: 'u-2', authorName: 'Marie' }),
			],
			now,
		)
		expect(timeline.filter((item) => item.type === 'group')).toHaveLength(2)
	})
})
