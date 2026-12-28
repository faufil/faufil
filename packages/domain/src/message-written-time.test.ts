import { describe, expect, it } from 'vitest'

import { isWrittenAtShown } from './message-written-time'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const receivedAt = new Date('2026-12-23T17:31:00Z')
const writtenBefore = (ms: number) => new Date(receivedAt.getTime() - ms)

describe('isWrittenAtShown', () => {
	it('shows a writing 3 hours before the arrival', () => {
		expect(isWrittenAtShown(receivedAt, writtenBefore(3 * HOUR))).toBe(true)
	})

	it('shows it from 2 minutes on, not at 1 min 59 s', () => {
		expect(isWrittenAtShown(receivedAt, writtenBefore(2 * MINUTE))).toBe(true)
		expect(isWrittenAtShown(receivedAt, writtenBefore(2 * MINUTE - 1000))).toBe(false)
	})

	it('shows nothing without a writing time, or one after the arrival', () => {
		expect(isWrittenAtShown(receivedAt, null)).toBe(false)
		expect(isWrittenAtShown(receivedAt, undefined)).toBe(false)
		expect(isWrittenAtShown(receivedAt, writtenBefore(-3 * HOUR))).toBe(false)
	})

	it('reads ISO strings as they travel on the wire', () => {
		const writtenAt = writtenBefore(3 * HOUR).toISOString()
		expect(isWrittenAtShown(receivedAt.toISOString(), writtenAt)).toBe(true)
	})
})
