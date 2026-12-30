import type { ConnectivityState } from './connectivity-state'
import type { OutboxEntry } from './poi-outbox'

// What the map's pill and « Envois » say about the phone's writes. Pure: the outbox, the
// record of what the server confirmed, and the channel in use. « Reçu » means the server
// answered, never that a request left: only a confirmed send enters the record.
// Positions have their own queue and never show here.

// Only internet exists so far; SMS, beacon and satellite get their own row when they ship.
export type SendChannel = 'wifi' | 'cellular' | 'offline' | 'sms' | 'beacon' | 'satellite'

export interface SentRecord {
	id: string
	operationId: string
	kind: OutboxEntry['kind']
	text?: string // A message's text, quoted in « Envois »
	channel: SendChannel
	at: number // When the server confirmed
}

export const RECEIVED_SHOWN_MS = 2000
export const SENT_LOG_KEPT_MS = 24 * 60 * 60 * 1000
const SENT_LOG_MAX = 100

// No reading yet counts as online, the same bet the outbox makes.
export function internetChannel(state: ConnectivityState | null): 'wifi' | 'cellular' | 'offline' {
	if (!state) return 'wifi'
	if (!state.online) return 'offline'
	return state.transport === 'cellular' ? 'cellular' : 'wifi'
}

export type SendPill =
	| { kind: 'idle'; channel: SendChannel }
	| { kind: 'sending'; channel: SendChannel }
	| { kind: 'received'; channel: SendChannel }
	// `channel` is 'offline' without network, or Wi-Fi or data when the server is out of reach.
	| { kind: 'waiting'; count: number; channel: SendChannel }

export function sendPill(input: {
	entries: readonly OutboxEntry[]
	log: readonly SentRecord[]
	channel: SendChannel
	// Internet is there and the Liaison is not down.
	canSend: boolean
	now: number
	// An SOS is up: its panel says how it goes, and the pill keeps the Operation's name.
	sos?: boolean
}): SendPill {
	const { entries, log, channel, canSend, now } = input
	if (input.sos) return { kind: 'idle', channel }
	const live = entries.filter((entry) => entry.status !== 'failed')
	if (live.some((entry) => entry.status === 'sending')) return { kind: 'sending', channel }
	if (live.length > 0)
		return canSend ? { kind: 'sending', channel } : { kind: 'waiting', count: live.length, channel }
	const last = log[0]
	if (last && now - last.at < RECEIVED_SHOWN_MS) return { kind: 'received', channel: last.channel }
	return { kind: 'idle', channel }
}

export type SendRowState = 'sending' | 'waiting' | 'failed' | 'received'

export interface SendRow {
	id: string
	kind: OutboxEntry['kind']
	text?: string
	channel: SendChannel
	at: number
	state: SendRowState
}

const ROW_ORDER: Record<SendRowState, number> = { sending: 0, waiting: 1, failed: 2, received: 3 }

function entryRow(entry: OutboxEntry, channel: SendChannel): SendRow {
	const state = entry.status === 'pending' ? 'waiting' : entry.status
	const text = entry.kind === 'message-send' ? entry.text : undefined
	return { id: entry.id, kind: entry.kind, text, channel, at: entry.createdAt, state }
}

export function sendsList(
	entries: readonly OutboxEntry[],
	log: readonly SentRecord[],
	channel: SendChannel,
	now: number,
): SendRow[] {
	const received = log
		.filter((record) => now - record.at <= SENT_LOG_KEPT_MS)
		.map(({ operationId: _, ...record }): SendRow => ({ ...record, state: 'received' }))
	return [...entries.map((entry) => entryRow(entry, channel)), ...received].sort(
		(a, b) => ROW_ORDER[a.state] - ROW_ORDER[b.state] || b.at - a.at,
	)
}

// Newest first, one record per write, nothing older than 24 h.
export function appendSent(
	log: readonly SentRecord[],
	record: SentRecord,
	now: number,
): SentRecord[] {
	const kept = log.filter((other) => other.id !== record.id && now - other.at <= SENT_LOG_KEPT_MS)
	return [record, ...kept].slice(0, SENT_LOG_MAX)
}
