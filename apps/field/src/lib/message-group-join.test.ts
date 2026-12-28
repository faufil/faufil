import { type TimelineItem, buildMessageTimeline } from './message-timeline'

// A late message's mention speaks for it alone, so it never shares a group.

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

function groupIds(items: TimelineItem[]): string[][] {
	return buildMessageTimeline(items, now)
		.filter((item) => item.type === 'group')
		.map((group) => group.items.map((item) => item.id))
}

describe('buildMessageTimeline, a message that arrived late', () => {
	it('gives a late message in the middle of a group its own group, and its own time', () => {
		const items = [
			message({ id: 'm-1', createdAt: new Date(2026, 7, 31, 10, 0) }),
			message({
				id: 'm-2',
				createdAt: new Date(2026, 7, 31, 10, 1),
				writtenAt: new Date(2026, 7, 31, 9, 30),
			}),
			message({ id: 'm-3', createdAt: new Date(2026, 7, 31, 10, 2) }),
		]
		expect(groupIds(items)).toEqual([['m-1'], ['m-2'], ['m-3']])
	})

	it('keeps grouping a message written less than 2 minutes before it arrived', () => {
		const items = [
			message({ id: 'm-1', createdAt: new Date(2026, 7, 31, 10, 0) }),
			message({
				id: 'm-2',
				createdAt: new Date(2026, 7, 31, 10, 1),
				writtenAt: new Date(2026, 7, 31, 10, 0),
			}),
		]
		expect(groupIds(items)).toEqual([['m-1', 'm-2']])
	})
})
