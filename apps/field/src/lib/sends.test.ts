import type { OutboxEntry } from './poi-outbox'
import {
	RECEIVED_SHOWN_MS,
	SENT_LOG_KEPT_MS,
	type SentRecord,
	appendSent,
	internetChannel,
	sendPill,
	sendsList,
} from './sends'

const NOW = 1_800_000_000_000

function status(id: string, overrides: Partial<OutboxEntry> = {}): OutboxEntry {
	return {
		kind: 'asset-set-status',
		id,
		operationId: 'op',
		statusId: 's',
		createdAt: NOW - 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	} as OutboxEntry
}

function sent(id: string, at: number, channel: SentRecord['channel'] = 'wifi'): SentRecord {
	return { id, operationId: 'op', kind: 'asset-set-status', channel, at }
}

describe('internetChannel', () => {
	it('says how the phone reaches internet', () => {
		expect(internetChannel({ online: true, transport: 'wifi' })).toBe('wifi')
		expect(internetChannel({ online: true, transport: 'cellular' })).toBe('cellular')
		expect(internetChannel({ online: true, transport: 'other' })).toBe('wifi')
		expect(internetChannel({ online: false, transport: 'cellular' })).toBe('offline')
	})

	it('assumes Wi-Fi before the first reading, as the outbox assumes online', () => {
		expect(internetChannel(null)).toBe('wifi')
	})
})

describe('sendPill', () => {
	const base = { log: [], channel: 'wifi' as const, canSend: true, now: NOW }

	it('rests on the Operation name with the channel in use', () => {
		expect(sendPill({ ...base, entries: [] })).toEqual({ kind: 'idle', channel: 'wifi' })
	})

	it('shows the send while an entry is in flight', () => {
		const entries = [status('a', { status: 'sending' }), status('b')]
		expect(sendPill({ ...base, entries, channel: 'cellular' })).toEqual({
			kind: 'sending',
			channel: 'cellular',
		})
	})

	it('counts what waits when nothing can leave', () => {
		const entries = [status('a'), status('b'), status('c')]
		expect(sendPill({ ...base, entries, channel: 'offline', canSend: false })).toEqual({
			kind: 'waiting',
			count: 3,
			channel: 'offline',
		})
	})

	it('keeps the Wi-Fi icon when the network is there but the server does not answer', () => {
		expect(sendPill({ ...base, entries: [status('a')], canSend: false })).toEqual({
			kind: 'waiting',
			count: 1,
			channel: 'wifi',
		})
	})

	it('keeps the Operation name during an SOS, whatever is in flight or waiting', () => {
		const entries = [status('a', { status: 'sending' }), status('b')]
		const log = [sent('c', NOW - 500)]
		const idle = { kind: 'idle', channel: 'offline' }
		expect(sendPill({ ...base, entries, log, sos: true, channel: 'offline' })).toEqual(idle)
		expect(sendPill({ ...base, entries, sos: true, canSend: false })).toEqual({
			kind: 'idle',
			channel: 'wifi',
		})
	})

	it('reads a pending entry as a send while the phone can send', () => {
		expect(sendPill({ ...base, entries: [status('a')] })).toEqual({
			kind: 'sending',
			channel: 'wifi',
		})
	})

	it('ignores an entry the server refused', () => {
		const entries = [status('a', { status: 'failed' })]
		expect(sendPill({ ...base, entries, canSend: false })).toEqual({
			kind: 'idle',
			channel: 'wifi',
		})
	})

	it('says « Reçu » for 2 s after the server confirmed, with the channel it went by', () => {
		const log = [sent('a', NOW - 500, 'cellular')]
		expect(sendPill({ ...base, entries: [], log })).toEqual({
			kind: 'received',
			channel: 'cellular',
		})
		expect(sendPill({ ...base, entries: [], log, now: NOW - 500 + RECEIVED_SHOWN_MS })).toEqual({
			kind: 'idle',
			channel: 'wifi',
		})
	})
})

describe('sendsList', () => {
	it('lists what is in flight, then what waits, then what the server received, newest first', () => {
		const entries = [
			status('waiting', { createdAt: NOW - 50 }),
			status('flying', { status: 'sending', createdAt: NOW - 100 }),
			status('refused', { status: 'failed', createdAt: NOW - 10 }),
		]
		const log = [sent('old', NOW - 5000), sent('new', NOW - 2000, 'cellular')]
		expect(
			sendsList(entries, log, 'offline', NOW).map((row) => [row.id, row.state, row.channel]),
		).toEqual([
			['flying', 'sending', 'offline'],
			['waiting', 'waiting', 'offline'],
			['refused', 'failed', 'offline'],
			['new', 'received', 'cellular'],
			['old', 'received', 'wifi'],
		])
	})

	it('keeps the message text so the row can quote it', () => {
		const message = {
			...status('m'),
			kind: 'message-send',
			targetType: 'asset',
			text: 'On arrive dans 10 minutes.',
		} as OutboxEntry
		expect(sendsList([message], [], 'wifi', NOW)[0]?.text).toBe('On arrive dans 10 minutes.')
	})

	it('drops what the server received more than 24 h ago', () => {
		const log = [sent('stale', NOW - SENT_LOG_KEPT_MS - 1), sent('fresh', NOW - 1000)]
		expect(sendsList([], log, 'wifi', NOW).map((row) => row.id)).toEqual(['fresh'])
	})
})

describe('appendSent', () => {
	it('adds the record once and forgets what is older than 24 h', () => {
		const log = [sent('stale', NOW - SENT_LOG_KEPT_MS - 1), sent('a', NOW - 10)]
		const next = appendSent(log, sent('a', NOW), NOW)
		expect(next.map((record) => [record.id, record.at])).toEqual([['a', NOW]])
	})

	it('keeps at most 100 records', () => {
		let log: SentRecord[] = []
		for (let index = 0; index < 120; index++) log = appendSent(log, sent(`r${index}`, NOW), NOW)
		expect(log).toHaveLength(100)
		expect(log[0]?.id).toBe('r119')
	})
})
