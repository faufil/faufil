import { describe, expect, it } from 'vitest'

import {
	type MessageFileRow,
	dayLabel,
	dayRange,
	fileLegend,
	filesSearchSchema,
	groupFilesByDay,
	viewerMessages,
} from './files-tab-helpers'

function file(overrides: Partial<MessageFileRow>): MessageFileRow {
	return {
		id: crypto.randomUUID(),
		messageId: 'message-1',
		mimeType: 'image/webp',
		size: 1000,
		name: 'pont.jpg',
		width: 640,
		height: 480,
		sentAt: new Date(2026, 11, 22, 10, 20).toISOString(),
		messageText: 'Le pont',
		authorName: 'Marie',
		authorAssetId: null,
		authorAssetName: null,
		fromCoordination: false,
		targetType: 'operation',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: null,
		threadLabel: null,
		...overrides,
	}
}

describe('filesSearchSchema', () => {
	it('keeps valid filters and drops a broken one instead of failing the route', () => {
		expect(filesSearchSchema.parse({ files: 'image', fileDay: '2026-12-20' })).toEqual({
			files: 'image',
			fileDay: '2026-12-20',
		})
		expect(filesSearchSchema.parse({ files: 'zip', fileAsset: 'abc', fileDay: 'demain' })).toEqual(
			{},
		)
	})
})

describe('dayRange', () => {
	const now = new Date(2026, 11, 23, 9, 30)

	it('gives the local day as [from, to)', () => {
		expect(dayRange('today', now)).toEqual({
			from: new Date(2026, 11, 23),
			to: new Date(2026, 11, 24),
		})
		expect(dayRange('yesterday', now)?.from).toEqual(new Date(2026, 11, 22))
		expect(dayRange('2026-02-28', now)).toEqual({
			from: new Date(2026, 1, 28),
			to: new Date(2026, 2, 1),
		})
	})

	it('has no bounds without a day', () => {
		expect(dayRange(undefined, now)).toBeNull()
	})
})

describe('groupFilesByDay', () => {
	it('one block per local day, documents apart from photos', () => {
		const pdf = file({ mimeType: 'application/pdf' })
		const photo = file({})
		const older = file({ sentAt: new Date(2026, 11, 21, 17, 5).toISOString() })
		const days = groupFilesByDay([pdf, photo, older])
		expect(days.map((day) => day.key)).toEqual(['2026-12-22', '2026-12-21'])
		expect(days[0]?.documents).toEqual([pdf])
		expect(days[0]?.images).toEqual([photo])
		expect(days[1]?.images).toEqual([older])
	})
})

describe('dayLabel', () => {
	const now = new Date(2026, 11, 23, 9, 30)
	it('says today and yesterday, a date otherwise', () => {
		expect(dayLabel(new Date(2026, 11, 23, 1), now)).toEqual({ kind: 'today' })
		expect(dayLabel(new Date(2026, 11, 22, 23), now)).toEqual({ kind: 'yesterday' })
		expect(dayLabel(new Date(2026, 11, 20), now).kind).toBe('date')
	})
})

describe('fileLegend', () => {
	it("names the author's Moyen, the Coordination author, or the fil", () => {
		expect(fileLegend(file({ authorAssetName: 'Twingo' }))).toEqual({
			kind: 'asset',
			name: 'Twingo',
		})
		expect(fileLegend(file({ fromCoordination: true }))).toEqual({
			kind: 'coordination',
			name: 'Marie',
		})
		expect(fileLegend(file({ threadLabel: 'Équipe 1' }))).toEqual({
			kind: 'thread',
			name: 'Équipe 1',
		})
	})
})

describe('viewerMessages', () => {
	it('rebuilds each Message with its loaded files, for the photo viewer', () => {
		const first = file({ id: 'a' })
		const second = file({ id: 'b' })
		const other = file({ id: 'c', messageId: 'message-2' })
		const messages = viewerMessages([first, second, other])
		const message = messages.find((m) => m.id === 'message-1')
		expect(message?.text).toBe('Le pont')
		expect(message?.attachments.map((a) => a.id).sort()).toEqual(['a', 'b'])
		expect(messages).toHaveLength(2)
	})
})
