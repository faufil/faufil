import { describe, expect, it } from 'vitest'

import { type LogEntry, matchesLogEntryFilter } from './log-entry'
import { createMessageInputSchema } from './message'
import { resolveWrittenAt } from './message-written-at'

const HOUR = 60 * 60 * 1000
const receivedAt = new Date('2026-12-23T17:31:00Z')
const operationCreatedAt = new Date('2026-12-23T08:00:00Z')

describe('resolveWrittenAt', () => {
	it('dates the writing as the arrival minus how long the message waited', () => {
		expect(resolveWrittenAt(receivedAt, 3 * HOUR, operationCreatedAt)).toEqual(
			new Date('2026-12-23T14:31:00Z'),
		)
	})

	it('equals the arrival for a message sent at once', () => {
		expect(resolveWrittenAt(receivedAt, 0, operationCreatedAt)).toEqual(receivedAt)
	})

	it('is null without a duration (an older app, or the App Coordination)', () => {
		expect(resolveWrittenAt(receivedAt, undefined, operationCreatedAt)).toBeNull()
	})

	it('is null for a negative duration', () => {
		expect(resolveWrittenAt(receivedAt, -1, operationCreatedAt)).toBeNull()
	})

	it('is null when the writing would predate the Operation', () => {
		expect(resolveWrittenAt(receivedAt, 10 * HOUR, operationCreatedAt)).toBeNull()
		expect(resolveWrittenAt(receivedAt, Number.MAX_SAFE_INTEGER, operationCreatedAt)).toBeNull()
	})
})

// The client-side twin of the Journal's SQL filter: a message written at 14:02 and
// received at 17:31 belongs to 14:00–15:00.
describe('matchesLogEntryFilter on a message held offline', () => {
	const entry: LogEntry = {
		id: crypto.randomUUID(),
		operationId: crypto.randomUUID(),
		authorId: 'author-1',
		kind: 'system',
		content: 'Alpha 2: Victime prise en charge',
		visibility: 'ORGANIZATION',
		targetType: 'message',
		targetId: crypto.randomUUID(),
		targetLabel: null,
		code: 'UPSTREAM_MESSAGE_SENT',
		level: '2',
		createdAt: new Date('2026-12-23T17:31:00Z'),
		occurredAt: new Date('2026-12-23T14:02:00Z'),
	}

	it('matches the hour it was written in', () => {
		const filter = { from: new Date('2026-12-23T14:00:00Z'), to: new Date('2026-12-23T15:00:00Z') }
		expect(matchesLogEntryFilter(entry, filter)).toBe(true)
	})

	it('not the hour it arrived in', () => {
		const filter = { from: new Date('2026-12-23T17:00:00Z'), to: new Date('2026-12-23T18:00:00Z') }
		expect(matchesLogEntryFilter(entry, filter)).toBe(false)
	})

	it('reads the arrival when no writing time is known', () => {
		const filter = { from: new Date('2026-12-23T17:00:00Z') }
		expect(matchesLogEntryFilter({ ...entry, occurredAt: null }, filter)).toBe(true)
	})
})

describe('createMessageInputSchema heldForMs', () => {
	const base = { operationId: crypto.randomUUID(), targetType: 'operation', text: 'hi' } as const

	it('accepts a negative or huge duration, so the message still passes', () => {
		expect(createMessageInputSchema.safeParse({ ...base, heldForMs: -5 }).success).toBe(true)
		expect(createMessageInputSchema.safeParse({ ...base, heldForMs: 1e15 }).success).toBe(true)
	})

	it('accepts a message without one', () => {
		expect(createMessageInputSchema.parse(base).heldForMs).toBeUndefined()
	})
})
