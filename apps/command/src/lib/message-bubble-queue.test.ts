import { describe, expect, it } from 'vitest'

import {
	BUBBLE_DURATION_MS,
	type BubbleQueueState,
	INITIAL_BUBBLE_QUEUE_STATE,
	reduceBubbleQueue,
	remainingBubbleMs,
} from './message-bubble-queue'

const DURATION = BUBBLE_DURATION_MS

function arrive(state: BubbleQueueState, id: string, nowMs: number) {
	return reduceBubbleQueue(state, { type: 'arrived', id, nowMs })
}

describe('reduceBubbleQueue (one bubble, a 10 s bar, paused while held)', () => {
	it('opens the bubble for the first message to arrive, with the full duration ahead', () => {
		const state = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 1000)
		expect(state.openId).toBe('msg-1')
		expect(state.othersCount).toBe(0)
		expect(remainingBubbleMs(state, 1000)).toBe(DURATION)
	})

	it('shows the latest message of a burst, counts the others and restarts the bar', () => {
		const first = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 1000)
		const second = arrive(first, 'msg-2', 4000)
		const third = arrive(second, 'msg-3', 6000)
		expect(third.openId).toBe('msg-3')
		expect(third.othersCount).toBe(2)
		expect(third.cycle).toBeGreaterThan(first.cycle)
		expect(remainingBubbleMs(third, 6000)).toBe(DURATION)
	})

	it('keeps the read text while held: a new message only raises the count', () => {
		const open = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 1000)
		const held = reduceBubbleQueue(open, { type: 'held', nowMs: 3000 })
		const after = arrive(held, 'msg-2', 5000)
		expect(after.openId).toBe('msg-1')
		expect(after.othersCount).toBe(1)
		expect(remainingBubbleMs(after, 50_000)).toBe(DURATION - 2000)
	})

	it('closes once the remaining time has run out, not before', () => {
		const open = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 1000)
		const early = reduceBubbleQueue(open, { type: 'expired', nowMs: 1000 + DURATION - 1 })
		expect(early.openId).toBe('msg-1')
		// A new object, so the caller's effect re-arms a timer for the time left.
		expect(early).not.toBe(open)
		expect(remainingBubbleMs(early, 1000 + DURATION - 1)).toBe(1)
		const due = reduceBubbleQueue(open, { type: 'expired', nowMs: 1000 + DURATION })
		expect(due).toEqual(INITIAL_BUBBLE_QUEUE_STATE)
	})

	it('stops the time while held and resumes where it was', () => {
		const open = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 0)
		const held = reduceBubbleQueue(open, { type: 'held', nowMs: 6000 })
		expect(reduceBubbleQueue(held, { type: 'expired', nowMs: 60_000 }).openId).toBe('msg-1')
		const released = reduceBubbleQueue(held, { type: 'released', nowMs: 60_000 })
		expect(remainingBubbleMs(released, 60_000)).toBe(DURATION - 6000)
		const early = reduceBubbleQueue(released, { type: 'expired', nowMs: 60_000 + 3999 })
		expect(early.openId).toBe('msg-1')
		expect(reduceBubbleQueue(released, { type: 'expired', nowMs: 64_000 }).openId).toBeNull()
	})

	it('ignores a second hold or a release without a hold', () => {
		const open = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 0)
		expect(reduceBubbleQueue(open, { type: 'released', nowMs: 500 })).toBe(open)
		const held = reduceBubbleQueue(open, { type: 'held', nowMs: 1000 })
		expect(reduceBubbleQueue(held, { type: 'held', nowMs: 5000 })).toBe(held)
	})

	it('closes on a manual close, and ignores a stale one', () => {
		const open = arrive(INITIAL_BUBBLE_QUEUE_STATE, 'msg-1', 1000)
		expect(reduceBubbleQueue(open, { type: 'closed', id: 'msg-2' })).toBe(open)
		const closed = reduceBubbleQueue(open, { type: 'closed', id: 'msg-1' })
		expect(closed).toEqual(INITIAL_BUBBLE_QUEUE_STATE)
	})

	it('closes after 10 s', () => {
		expect(BUBBLE_DURATION_MS).toBe(10_000)
	})
})
