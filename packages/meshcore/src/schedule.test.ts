import { describe, expect, it } from 'vitest'

import { DUTY_CYCLE_LIMIT_MS } from './airtime'
import {
	type Outgoing,
	type RadioConditions,
	type RadioQueue,
	addAirtime,
	confirmSos,
	emptyRadioQueue,
	enqueue,
	heardOfflineTeammate,
	nextSend,
	readRadioQueue,
	saveRadioQueue,
} from './schedule'

const SECOND = 1000
const MINUTE = 60 * SECOND

const item = (kind: Outgoing['kind'], id: string, extra: Partial<Outgoing> = {}): Outgoing => ({
	kind,
	id,
	data: new Uint8Array(kind === 'message' ? 60 : 20),
	...extra,
})

const offline = (now: number, more: Partial<RadioConditions> = {}): RadioConditions => ({
	now,
	online: false,
	paused: false,
	network: 'team',
	positionIntervalMs: 5 * MINUTE,
	...more,
})

// Everything that may leave now, in order.
function drain(queue: RadioQueue, c: RadioConditions) {
	const sent: Outgoing[] = []
	let q = queue
	for (;;) {
		const next = nextSend(q, c)
		q = next.queue
		if (!next.send) return { queue: q, sent, retryAt: next.retryAt }
		sent.push(next.send)
	}
}

// One phone for an hour: a new position every 30 s, `events` at given seconds.
function simulate(
	events: Record<number, (q: RadioQueue) => RadioQueue>,
	conditions: (now: number) => Partial<RadioConditions> = () => ({}),
	untilMs = 60 * MINUTE,
) {
	let queue = emptyRadioQueue()
	const sent: { at: number; kind: string; id: string }[] = []
	for (let now = 0; now < untilMs; now += 10 * SECOND) {
		if (now % (30 * SECOND) === 0) queue = enqueue(queue, item('position', `p${now}`))
		const event = events[now / SECOND]
		if (event) queue = event(queue)
		const result = drain(queue, offline(now, conditions(now)))
		queue = result.queue
		for (const s of result.sent) sent.push({ at: now, kind: s.kind, id: s.id })
	}
	return { queue, sent }
}

const kinds = <T extends { kind: string }>(sent: T[], kind: string) =>
	sent.filter((s) => s.kind === kind)

describe('positions', () => {
	it('sends one position every 5 minutes without internet, the latest one', () => {
		const { sent } = simulate({}, () => ({}), 50 * MINUTE)
		const positions = kinds(sent, 'position')
		expect(positions).toHaveLength(10)
		expect(positions.map((p) => p.at / MINUTE)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45])
		expect(positions[1]?.id).toBe(`p${5 * MINUTE}`)
	})

	it('never sends a position with internet or in Pause', () => {
		expect(kinds(simulate({}, () => ({ online: true })).sent, 'position')).toEqual([])
		expect(kinds(simulate({}, () => ({ paused: true })).sent, 'position')).toEqual([])
	})

	it('waits 15 minutes at least on the public network, 2 minutes on ours', () => {
		const pub = simulate({}, () => ({ network: 'public', positionIntervalMs: 2 * MINUTE }))
		expect(kinds(pub.sent, 'position').map((p) => p.at / MINUTE)).toEqual([0, 15, 30, 45])
		const team = simulate({}, () => ({ positionIntervalMs: 1 * MINUTE }), 10 * MINUTE)
		expect(kinds(team.sent, 'position').map((p) => p.at / MINUTE)).toEqual([0, 2, 4, 6, 8])
	})

	it('keeps one position waiting, the newest', () => {
		let q = enqueue(emptyRadioQueue(), item('position', 'a'))
		q = enqueue(q, item('position', 'b'))
		expect(q.waiting.map((w) => w.id)).toEqual(['b'])
	})
})

describe('the SOS', () => {
	it('goes again every 30 s for 5 minutes, then every 2 minutes, until confirmed', () => {
		const start = 22 * 60
		const { sent } = simulate({
			[start]: (q) => enqueue(q, item('sos', 's1')),
			[start + 15 * 60]: (q) => confirmSos(q, 's1'),
		})
		const sos = kinds(sent, 'sos').map((s) => s.at / SECOND - start)
		expect(sos).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 420, 540, 660, 780])
		// The positions keep their rhythm around it.
		expect(kinds(sent, 'position')).toHaveLength(12)
		const firstAfter = sent.findIndex((s) => s.at === start * SECOND)
		expect(sent[firstAfter]?.kind).toBe('sos')
	})

	it('repeats every minute, then every 5 minutes, on the public network', () => {
		const { sent } = simulate(
			{ 0: (q) => enqueue(q, item('sos', 's1')) },
			() => ({ network: 'public' }),
			20 * MINUTE,
		)
		const sos = kinds(sent, 'sos').map((s) => s.at / MINUTE)
		expect(sos).toEqual([0, 1, 2, 3, 4, 5, 10, 15])
	})

	it('goes in Pause, alone', () => {
		const { sent } = simulate(
			{
				0: (q) => enqueue(enqueue(q, item('message', 'm1')), item('sos', 's1')),
			},
			() => ({ paused: true }),
			2 * MINUTE,
		)
		expect(new Set(sent.map((s) => s.kind))).toEqual(new Set(['sos']))
		expect(sent.length).toBeGreaterThan(1)
	})

	it('keeps going when internet comes back, until the server confirms', () => {
		const { sent } = simulate(
			{ 0: (q) => enqueue(q, item('sos', 's1')), 90: (q) => confirmSos(q, 's1') },
			(now) => ({ online: now >= MINUTE }),
			5 * MINUTE,
		)
		expect(kinds(sent, 'sos').map((s) => s.at / SECOND)).toEqual([0, 30, 60])
	})

	it('a new SOS starts again fast, the same one is not doubled', () => {
		let q = enqueue(emptyRadioQueue(), item('sos', 's1'))
		q = drain(q, offline(0)).queue
		expect(enqueue(q, item('sos', 's1'))).toBe(q)
		q = enqueue(q, item('sos', 's2'))
		expect(drain(q, offline(1000)).sent.map((s) => s.id)).toEqual(['s2'])
	})
})

describe('messages and status', () => {
	it('go at once without internet, in order: SOS, replies and status, messages, position', () => {
		let q = emptyRadioQueue()
		for (const i of [
			item('position', 'p'),
			item('message', 'm'),
			item('status', 'st'),
			item('reply', 'r'),
			item('sos', 's'),
		]) {
			q = enqueue(q, i)
		}
		expect(drain(q, offline(0)).sent.map((s) => s.id)).toEqual(['s', 'st', 'r', 'm', 'p'])
	})

	it('with internet, only a team message goes, and only for a teammate heard without internet', () => {
		const online = offline(40 * MINUTE, { online: true })
		let q = enqueue(emptyRadioQueue(), item('message', 'team', { team: true }))
		q = enqueue(q, item('message', 'asset'))
		q = enqueue(q, item('status', 'st'))
		q = enqueue(q, item('reply', 'r'))
		expect(drain(q, online).sent.map((s) => s.id)).toEqual(['r'])

		const heard = heardOfflineTeammate(q, 15 * MINUTE)
		expect(drain(heard, online).sent.map((s) => s.id)).toEqual(['r', 'team'])
		const tooOld = heardOfflineTeammate(q, 5 * MINUTE)
		expect(drain(tooOld, online).sent.map((s) => s.id)).toEqual(['r'])
	})

	it('wait in Pause, and go when it ends', () => {
		const q = enqueue(emptyRadioQueue(), item('message', 'm'))
		const paused = drain(q, offline(0, { paused: true }))
		expect(paused.sent).toEqual([])
		expect(drain(paused.queue, offline(1000)).sent.map((s) => s.id)).toEqual(['m'])
	})

	it('refuses data longer than a packet', () => {
		const big = item('message', 'm', { data: new Uint8Array(166) })
		expect(() => enqueue(emptyRadioQueue(), big)).toThrow(RangeError)
	})
})

describe('the 10 % of airtime', () => {
	it('lets the SOS pass first and makes the rest wait', () => {
		// The relays used almost all of the hour.
		let q = addAirtime(emptyRadioQueue(), 0, DUTY_CYCLE_LIMIT_MS - 1500)
		q = enqueue(q, item('message', 'm'))
		q = enqueue(q, item('sos', 's'))
		const result = drain(q, offline(1000))
		expect(result.sent.map((s) => s.id)).toEqual(['s'])
		// Next: the SOS again, 30 s later. The message waits for the hour to pass.
		expect(result.retryAt).toBe(31 * SECOND)
		expect(drain(result.queue, offline(59 * MINUTE)).sent.map((s) => s.id)).toEqual(['s'])
		expect(drain(result.queue, offline(60 * MINUTE)).sent.map((s) => s.id)).toEqual(['s', 'm'])
	})

	it('never goes over the limit in an hour of packets', () => {
		let q = emptyRadioQueue()
		for (let i = 0; i < 2000; i++) q = enqueue(q, item('message', `m${i}`))
		const { queue, sent } = drain(q, offline(0))
		expect(sent.length).toBeGreaterThan(100)
		expect(sent.length).toBeLessThan(2000)
		const used = queue.airtime.reduce((sum, a) => sum + a.ms, 0)
		expect(used).toBeLessThanOrEqual(DUTY_CYCLE_LIMIT_MS)
	})
})

describe('saving the queue', () => {
	it('reads back what it saved, after the app was closed', () => {
		let q = enqueue(emptyRadioQueue(), item('sos', 's1'))
		q = enqueue(q, item('message', 'm', { team: true, data: Uint8Array.from([1, 2, 3]) }))
		q = drain(q, offline(0, { paused: true })).queue
		q = heardOfflineTeammate(q, 5)

		const read = readRadioQueue(saveRadioQueue(q))
		expect(read).toEqual(q)
		expect(read.waiting[0]?.data).toBeInstanceOf(Uint8Array)
		// The SOS keeps its rhythm: not again before 30 s.
		expect(drain(read, offline(10 * SECOND, { paused: true })).sent).toEqual([])
		expect(drain(read, offline(30 * SECOND, { paused: true })).sent.map((s) => s.id)).toEqual([
			's1',
		])
	})

	it('starts empty from nothing or from damaged text', () => {
		expect(readRadioQueue(null)).toEqual(emptyRadioQueue())
		expect(readRadioQueue('{oops')).toEqual(emptyRadioQueue())
		expect(readRadioQueue('{"version":99}')).toEqual(emptyRadioQueue())
		expect(readRadioQueue('{"version":1,"waiting":[],"airtime":null}')).toEqual(emptyRadioQueue())
	})
})

describe('one hour in the field', () => {
	it('ten positions, a SOS in the middle, the app closed, then internet back', () => {
		const sosAt = 22 * 60
		const { sent, queue } = simulate(
			{
				[sosAt]: (q) => enqueue(q, item('sos', 's1')),
				// The app is closed and opened again: the queue is read back from what it saved.
				[sosAt + 4 * 60]: (q) => readRadioQueue(saveRadioQueue(q)),
				[sosAt + 8 * 60]: (q) => confirmSos(q, 's1'),
			},
			(now) => ({ online: now >= 50 * MINUTE }),
		)
		const positions = kinds(sent, 'position').map((p) => p.at / MINUTE)
		expect(positions).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45])
		const sos = kinds(sent, 'sos').map((s) => s.at / SECOND - sosAt)
		expect(sos).toEqual([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 420])
		expect(queue.sos).toBeNull()
		expect(queue.waiting).toEqual([])
	})
})
