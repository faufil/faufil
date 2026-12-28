import { describe, expect, it } from 'vitest'

import { hashTrackerSecret } from './tracker-secret'

describe('hashTrackerSecret', () => {
	it('is deterministic — the same secret always hashes to the same value (so report can look a tracker up by it)', () => {
		expect(hashTrackerSecret('s3cret-token')).toBe(hashTrackerSecret('s3cret-token'))
	})

	it('produces a 64-char hex SHA-256 digest', () => {
		expect(hashTrackerSecret('s3cret-token')).toMatch(/^[0-9a-f]{64}$/)
	})

	it('maps different secrets to different hashes', () => {
		expect(hashTrackerSecret('secret-a')).not.toBe(hashTrackerSecret('secret-b'))
	})

	it('never returns the clear secret', () => {
		expect(hashTrackerSecret('s3cret-token')).not.toContain('s3cret-token')
	})
})
