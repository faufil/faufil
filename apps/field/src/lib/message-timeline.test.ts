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

function queued(overrides: Partial<Extract<TimelineItem, { kind: 'queued' }>> = {}): TimelineItem {
	return {
		kind: 'queued',
		id: 'q-1',
		text: 'En route',
		createdAt: new Date(2026, 7, 31, 10, 5),
		urgent: false,
		status: 'pending',
		failureMessageKey: null,
		...overrides,
	}
}

describe('buildMessageTimeline', () => {
	it('groups consecutive messages from the same peer under one group', () => {
		const items = [
			message({ id: 'm-1', authorName: 'Alpha 2' }),
			message({ id: 'm-2', authorName: 'Alpha 2', createdAt: new Date(2026, 7, 31, 10, 1) }),
		]
		const result = buildMessageTimeline(items, now)
		const groups = result.filter((item) => item.type === 'group')
		expect(groups).toHaveLength(1)
		expect(groups[0]?.items).toHaveLength(2)
	})

	it('starts a new group when the sender changes, even with no day boundary', () => {
		const items = [
			message({ id: 'm-1', senderKind: 'peer', authorName: 'Alpha 2' }),
			message({
				id: 'm-2',
				senderKind: 'self',
				authorName: '',
				createdAt: new Date(2026, 7, 31, 10, 1),
			}),
		]
		const result = buildMessageTimeline(items, now)
		const groups = result.filter((item) => item.type === 'group')
		expect(groups).toHaveLength(2)
	})

	it('starts a new group when a different peer follows another peer, even sharing "peer" kind', () => {
		const items = [
			message({ id: 'm-1', senderKind: 'peer', authorName: 'Alpha 1' }),
			message({
				id: 'm-2',
				senderKind: 'peer',
				authorName: 'Alpha 2',
				createdAt: new Date(2026, 7, 31, 10, 1),
			}),
		]
		const result = buildMessageTimeline(items, now)
		expect(result.filter((item) => item.type === 'group')).toHaveLength(2)
	})

	it('inserts one day separator per calendar day, in front of that day’s first group', () => {
		const items = [
			message({ id: 'm-1', createdAt: new Date(2026, 7, 30, 10, 0) }),
			message({ id: 'm-2', createdAt: new Date(2026, 7, 31, 9, 0) }),
		]
		const result = buildMessageTimeline(items, now)
		expect(result.map((item) => item.type)).toEqual(['day', 'group', 'day', 'group'])
	})

	it('breaks a group across a day boundary even for the same sender', () => {
		const items = [
			message({
				id: 'm-1',
				senderKind: 'self',
				authorName: '',
				createdAt: new Date(2026, 7, 30, 23, 0),
			}),
			message({
				id: 'm-2',
				senderKind: 'self',
				authorName: '',
				createdAt: new Date(2026, 7, 31, 0, 5),
			}),
		]
		const result = buildMessageTimeline(items, now)
		const groups = result.filter((item) => item.type === 'group')
		expect(groups).toHaveLength(2)
		expect(groups.every((group) => group.items.length === 1)).toBe(true)
	})

	it('groups a queued entry with a preceding self message — both are the reader’s own', () => {
		const items = [
			message({
				id: 'm-1',
				senderKind: 'self',
				authorName: '',
				createdAt: new Date(2026, 7, 31, 10, 0),
			}),
			queued({ id: 'q-1', createdAt: new Date(2026, 7, 31, 10, 5) }),
		]
		const result = buildMessageTimeline(items, now)
		const groups = result.filter((item) => item.type === 'group')
		expect(groups).toHaveLength(1)
		expect(groups[0]?.items.map((item) => item.id)).toEqual(['m-1', 'q-1'])
	})

	it('returns an empty timeline for no items', () => {
		expect(buildMessageTimeline([], now)).toEqual([])
	})
})
