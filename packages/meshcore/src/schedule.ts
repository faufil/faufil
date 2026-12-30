// What the phone sends through its beacon, and when. Pure: the time is always a parameter and
// the state is a plain value the app saves and reads back, so it survives the app being closed.
// The packet itself, Bluetooth and the server are elsewhere.
import {
	type AirtimeUse,
	DUTY_CYCLE_LIMIT_MS,
	airtimeFreeAt,
	channelDataAirtimeMs,
	inAirtimeWindow,
} from './airtime'
import { MAX_CHANNEL_DATA_LENGTH } from './protocol'
import type { NetworkKind } from './radio'

const SECOND = 1000
const MINUTE = 60 * SECOND

// Rhythm of the positions. The Connecteur sets it, 5 minutes at first.
export const DEFAULT_POSITION_INTERVAL_MS = 5 * MINUTE
export const MIN_POSITION_INTERVAL_MS: Record<NetworkKind, number> = {
	team: 2 * MINUTE,
	// The public network is shared with everyone near its relays.
	public: 15 * MINUTE,
}

// A SOS goes again until the server confirms it: fast at first, then slower.
export const SOS_REPEAT: Record<
	NetworkKind,
	{ fastMs: number; fastForMs: number; slowMs: number }
> = {
	team: { fastMs: 30 * SECOND, fastForMs: 5 * MINUTE, slowMs: 2 * MINUTE },
	public: { fastMs: 1 * MINUTE, fastForMs: 5 * MINUTE, slowMs: 5 * MINUTE },
}

// With internet, a team message goes by radio too if a teammate without internet was heard lately.
export const OFFLINE_TEAMMATE_HEARD_MS = 30 * MINUTE

// The SOS and what the server answers go first, then status, messages, and the position last.
export type OutgoingKind = 'sos' | 'reply' | 'status' | 'message' | 'position'

const RANK: Record<OutgoingKind, number> = { sos: 0, reply: 1, status: 1, message: 2, position: 3 }

export interface Outgoing {
	kind: OutgoingKind
	// Chosen by the app. A SOS with another id replaces the one being repeated.
	id: string
	data: Uint8Array
	// Messages only: written to the person's Équipe.
	team?: boolean
}

export interface RadioQueue {
	sos: { item: Outgoing; firstSentAt: number | null; lastSentAt: number | null } | null
	// Everything but the SOS, in the order it came. At most one position.
	waiting: Outgoing[]
	lastPositionSentAt: number | null
	offlineTeammateHeardAt: number | null
	// What went on the air in the last hour, ours and the relays' when the beacon tells.
	airtime: AirtimeUse[]
}

export interface RadioConditions {
	now: number
	online: boolean
	paused: boolean
	network: NetworkKind
	positionIntervalMs: number
}

export function emptyRadioQueue(): RadioQueue {
	return {
		sos: null,
		waiting: [],
		lastPositionSentAt: null,
		offlineTeammateHeardAt: null,
		airtime: [],
	}
}

export function enqueue(queue: RadioQueue, item: Outgoing): RadioQueue {
	if (item.data.length > MAX_CHANNEL_DATA_LENGTH) {
		throw new RangeError(`${item.data.length} bytes, a packet carries ${MAX_CHANNEL_DATA_LENGTH}`)
	}
	if (item.kind === 'sos') {
		if (queue.sos?.item.id === item.id) return queue
		return { ...queue, sos: { item, firstSentAt: null, lastSentAt: null } }
	}
	// A new position replaces the one waiting.
	const waiting =
		item.kind === 'position' ? queue.waiting.filter((w) => w.kind !== 'position') : queue.waiting
	if (waiting.some((w) => w.id === item.id)) return queue
	return { ...queue, waiting: [...waiting, item] }
}

// The server confirmed the SOS, by internet or by radio: it stops.
export function confirmSos(queue: RadioQueue, id: string): RadioQueue {
	return queue.sos?.item.id === id ? { ...queue, sos: null } : queue
}

export function heardOfflineTeammate(queue: RadioQueue, at: number): RadioQueue {
	const last = queue.offlineTeammateHeardAt
	return last !== null && last >= at ? queue : { ...queue, offlineTeammateHeardAt: at }
}

// Airtime the beacon spent relaying others, when it gives it.
export function addAirtime(queue: RadioQueue, at: number, ms: number): RadioQueue {
	return { ...queue, airtime: [...queue.airtime, { at, ms }] }
}

export function positionIntervalMs(conditions: RadioConditions): number {
	return Math.max(conditions.positionIntervalMs, MIN_POSITION_INTERVAL_MS[conditions.network])
}

// When the SOS should go next, from its first emission.
function sosDueAt(queue: RadioQueue, network: NetworkKind): number | null {
	const sos = queue.sos
	if (!sos) return null
	if (sos.firstSentAt === null || sos.lastSentAt === null) return Number.NEGATIVE_INFINITY
	const { fastMs, fastForMs, slowMs } = SOS_REPEAT[network]
	const fast = sos.lastSentAt - sos.firstSentAt < fastForMs
	return sos.lastSentAt + (fast ? fastMs : slowMs)
}

function teammateWaitsByRadio(queue: RadioQueue, now: number): boolean {
	const heard = queue.offlineTeammateHeardAt
	return heard !== null && now - heard < OFFLINE_TEAMMATE_HEARD_MS
}

// With internet, what the internet carries is not sent again by radio.
function stillForRadio(item: Outgoing, queue: RadioQueue, c: RadioConditions): boolean {
	if (!c.online) return item.kind !== 'position' || !c.paused
	if (item.kind === 'reply') return true
	if (item.kind === 'message') return item.team === true && teammateWaitsByRadio(queue, c.now)
	return false
}

// When a waiting item may go, leaving the airtime aside. In Pause, only the SOS goes.
function itemDueAt(item: Outgoing, queue: RadioQueue, c: RadioConditions): number | null {
	if (c.paused) return null
	if (item.kind !== 'position' || queue.lastPositionSentAt === null) return c.now
	return queue.lastPositionSentAt + positionIntervalMs(c)
}

export type NextSend =
	| { send: Outgoing; queue: RadioQueue }
	// Nothing to send now. `retryAt`: the time to ask again, null when only something new changes it.
	| { send: null; queue: RadioQueue; retryAt: number | null }

interface Candidate {
	item: Outgoing
	dueAt: number
	airtimeMs: number
	// Room left on the air for it: the others stop one full packet early, so a SOS always has room.
	limitMs: number
}

function candidates(queue: RadioQueue, c: RadioConditions): Candidate[] {
	const fullPacket = channelDataAirtimeMs(MAX_CHANNEL_DATA_LENGTH, c.network)
	const list: Candidate[] = []
	const sosAt = sosDueAt(queue, c.network)
	if (queue.sos && sosAt !== null) {
		const { item } = queue.sos
		const airtimeMs = channelDataAirtimeMs(item.data.length, c.network)
		list.push({ item, dueAt: sosAt, airtimeMs, limitMs: DUTY_CYCLE_LIMIT_MS })
	}
	const waiting = [...queue.waiting].sort((a, b) => RANK[a.kind] - RANK[b.kind])
	for (const item of waiting) {
		const dueAt = itemDueAt(item, queue, c)
		if (dueAt === null) continue
		const airtimeMs = channelDataAirtimeMs(item.data.length, c.network)
		list.push({ item, dueAt, airtimeMs, limitMs: DUTY_CYCLE_LIMIT_MS - fullPacket })
	}
	return list
}

function markSent(queue: RadioQueue, chosen: Candidate, now: number): RadioQueue {
	const airtime = [...queue.airtime, { at: now, ms: chosen.airtimeMs }]
	const { item } = chosen
	if (item.kind === 'sos' && queue.sos) {
		const firstSentAt = queue.sos.firstSentAt ?? now
		return { ...queue, airtime, sos: { item, firstSentAt, lastSentAt: now } }
	}
	const waiting = queue.waiting.filter((w) => w !== item)
	const lastPositionSentAt = item.kind === 'position' ? now : queue.lastPositionSentAt
	return { ...queue, airtime, waiting, lastPositionSentAt }
}

// What leaves now, if anything. What is sent is taken out of the queue (a SOS stays until
// confirmed), and its airtime counted: send it, or put it back with `enqueue`.
export function nextSend(queue: RadioQueue, c: RadioConditions): NextSend {
	const tidy: RadioQueue = {
		...queue,
		waiting: queue.waiting.filter((item) => stillForRadio(item, queue, c)),
		airtime: queue.airtime.filter((use) => inAirtimeWindow(use, c.now)),
	}
	let retryAt: number | null = null
	// In order. One that waits for its rhythm (the SOS between two repeats, the position) lets the
	// next ones go; one that waits for airtime makes all the next ones wait.
	for (const candidate of candidates(tidy, c)) {
		const freeAt = airtimeFreeAt(tidy.airtime, c.now, candidate.airtimeMs, candidate.limitMs)
		const at = Math.max(candidate.dueAt, freeAt)
		if (at <= c.now) return { send: candidate.item, queue: markSent(tidy, candidate, c.now) }
		retryAt = retryAt === null ? at : Math.min(retryAt, at)
		if (freeAt > c.now) break
	}
	return { send: null, queue: tidy, retryAt }
}

// Saving and reading back the queue: JSON, with the bytes as arrays of numbers.
interface SavedOutgoing extends Omit<Outgoing, 'data'> {
	data: number[]
}

function saveItem(item: Outgoing): SavedOutgoing {
	return { ...item, data: Array.from(item.data) }
}

function readItem(saved: SavedOutgoing): Outgoing {
	return { ...saved, data: Uint8Array.from(saved.data) }
}

const SAVED_VERSION = 1

export function saveRadioQueue(queue: RadioQueue): string {
	return JSON.stringify({
		version: SAVED_VERSION,
		...queue,
		sos: queue.sos && { ...queue.sos, item: saveItem(queue.sos.item) },
		waiting: queue.waiting.map(saveItem),
	})
}

// A queue saved by another version, or damaged, gives an empty queue.
export function readRadioQueue(text: string | null): RadioQueue {
	if (!text) return emptyRadioQueue()
	try {
		const saved = JSON.parse(text)
		if (saved?.version !== SAVED_VERSION) return emptyRadioQueue()
		if (!Array.isArray(saved.waiting) || !Array.isArray(saved.airtime)) return emptyRadioQueue()
		return {
			sos: saved.sos && { ...saved.sos, item: readItem(saved.sos.item) },
			waiting: saved.waiting.map(readItem),
			lastPositionSentAt: saved.lastPositionSentAt,
			offlineTeammateHeardAt: saved.offlineTeammateHeardAt,
			airtime: saved.airtime,
		}
	} catch {
		return emptyRadioQueue()
	}
}
