import { describe, expect, it } from 'vitest'

import { deriveRecentAccountStatus } from './recent-accounts'

const NOW = new Date('2026-09-17T12:00:00Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000)

describe('deriveRecentAccountStatus (ordered rules, first match wins)', () => {
	it('rule 1: no Operation at all → "withoutOperation", regardless of session recency', () => {
		expect(deriveRecentAccountStatus({ operationCount: 0, lastSessionAt: null }, NOW)).toEqual({
			status: 'withoutOperation',
			inactiveDays: null,
			tone: 'warn',
		})

		expect(
			deriveRecentAccountStatus({ operationCount: 0, lastSessionAt: new Date() }, NOW),
		).toEqual({ status: 'withoutOperation', inactiveDays: null, tone: 'warn' })
	})

	it('rule 1 beats rule 2/3: no Operation but a 20-day-old session is still "withoutOperation", never "inactive"', () => {
		const result = deriveRecentAccountStatus({ operationCount: 0, lastSessionAt: daysAgo(20) }, NOW)
		expect(result.status).toBe('withoutOperation')
		expect(result.status).not.toBe('inactive')
	})

	it('rule 2: an Operation but never any session → "neverLoggedIn"', () => {
		expect(deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: null }, NOW)).toEqual({
			status: 'neverLoggedIn',
			inactiveDays: null,
			tone: 'warn',
		})
	})

	it('rule 3: last session 15 days ago or more → "inactive", the red/danger tier', () => {
		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(15) }, NOW),
		).toEqual({ status: 'inactive', inactiveDays: 15, tone: 'danger' })

		const result = deriveRecentAccountStatus({ operationCount: 2, lastSessionAt: daysAgo(30) }, NOW)
		expect(result.inactiveDays).toBe(30)
		expect(result.tone).toBe('danger')
	})

	it('rule 4: last session between 3 and 15 days ago → "inactive", the orange/warn tier', () => {
		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(3) }, NOW),
		).toEqual({ status: 'inactive', inactiveDays: 3, tone: 'warn' })

		const result = deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(4) }, NOW)
		expect(result.inactiveDays).toBe(4)
		expect(result.tone).toBe('warn')

		// Just under the 15-day line still reads "warn", never "danger".
		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(14) }, NOW).tone,
		).toBe('warn')
	})

	it('rule 5: last session under 3 days ago → "active"', () => {
		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(2) }, NOW),
		).toEqual({ status: 'active', inactiveDays: null, tone: 'ok' })

		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: new Date() }, NOW),
		).toEqual({ status: 'active', inactiveDays: null, tone: 'ok' })
	})

	it('accepts a string timestamp the same way as a Date (tRPC output round-trips dates as ISO strings)', () => {
		expect(
			deriveRecentAccountStatus({ operationCount: 1, lastSessionAt: daysAgo(1).toISOString() }, NOW)
				.status,
		).toBe('active')
	})
})
