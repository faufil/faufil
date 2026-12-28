import { describe, expect, it } from 'vitest'

import {
	type CopyableFrame,
	accuracyLevel,
	formatFrameTimestamp,
	framesToCopyText,
	isSameDay,
	latencyLevel,
	uploadsToCopyText,
} from './tracker-frames-format'

describe('formatFrameTimestamp', () => {
	const now = new Date('2026-08-12T14:00:00')

	it('shows time only when the frame is on the current day', () => {
		const sameDay = new Date('2026-08-12T09:30:00')
		expect(formatFrameTimestamp(sameDay, 'fr', now)).toBe('09:30:00')
	})

	it('shows the full date+time when the frame is on another day', () => {
		const otherDay = new Date('2026-08-11T23:30:00')
		expect(formatFrameTimestamp(otherDay, 'fr', now)).toBe('11/08/2026 23:30:00')
	})
})

describe('isSameDay', () => {
	it('is true for two instants on the same calendar day, false across midnight', () => {
		expect(isSameDay(new Date('2026-08-12T00:00:00'), new Date('2026-08-12T23:59:59'))).toBe(true)
		expect(isSameDay(new Date('2026-08-12T23:59:59'), new Date('2026-08-13T00:00:00'))).toBe(false)
	})
})

describe('latencyLevel (orange > 30s, red > 2 min)', () => {
	it('maps lag to the three levels at the right boundaries', () => {
		expect(latencyLevel(0)).toBe('normal')
		expect(latencyLevel(30)).toBe('normal')
		expect(latencyLevel(31)).toBe('warning')
		expect(latencyLevel(120)).toBe('warning')
		expect(latencyLevel(121)).toBe('critical')
	})
})

describe('accuracyLevel (orange > 10 m, red > 20 m)', () => {
	it('maps accuracy to the three levels at the right boundaries', () => {
		expect(accuracyLevel(5)).toBe('normal')
		expect(accuracyLevel(10)).toBe('normal')
		expect(accuracyLevel(11)).toBe('warning')
		expect(accuracyLevel(20)).toBe('warning')
		expect(accuracyLevel(21)).toBe('critical')
	})
})

describe('framesToCopyText', () => {
	const frame: CopyableFrame = {
		capturedAt: '2026-08-12T09:30:00Z',
		receivedAt: '2026-08-12T09:30:12Z',
		lagSeconds: 12,
		lat: 48.85661,
		lon: 2.35222,
		accuracy: 8.4,
		heading: 91.6,
		speed: 2.34,
		batteryLevel: 77,
	}

	it('emits a header plus one line per frame, with the key fields', () => {
		const text = framesToCopyText(
			[frame, { ...frame, heading: null, speed: null, batteryLevel: null }],
			'fr',
		)
		const lines = text.split('\n')
		expect(lines).toHaveLength(3) // header + 2 rows
		expect(lines[0]).toContain('latence')
		expect(lines[1]).toContain('48.85661, 2.35222')
		expect(lines[1]).toContain('12s')
		expect(lines[1]).toContain('8 m')
		expect(lines[1]).toContain('77%')
		// Missing optional fields render as a dash, not "null".
		expect(lines[2]).toContain('—')
		expect(lines[2]).not.toContain('null')
	})

	it('is empty-safe (header only) for no frames', () => {
		expect(framesToCopyText([], 'fr').split('\n')).toHaveLength(1)
	})
})

describe('uploadsToCopyText', () => {
	it('emits one sequence-tagged block per upload with its log body', () => {
		const text = uploadsToCopyText(
			[
				{ createdAt: '2026-08-12T09:00:00Z', fromSeq: 10, toSeq: 20, log: 'line-a\nline-b' },
				{ createdAt: '2026-08-12T09:05:00Z', fromSeq: 21, toSeq: 25, log: 'line-c' },
			],
			'fr',
		)
		expect(text).toContain('seq 10–20')
		expect(text).toContain('line-a\nline-b')
		expect(text).toContain('seq 21–25')
		// Blocks separated by a blank line.
		expect(text).toContain('\n\n')
	})
})
