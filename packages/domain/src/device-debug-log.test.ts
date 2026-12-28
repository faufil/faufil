import { describe, expect, it } from 'vitest'

import { listDeviceDebugLogsInputSchema, listTrackerDebugLogsInputSchema } from './device-debug-log'

// Both of these are tRPC *inputs* and the repo has no data transformer, so the
// client sends ISO **strings** for `from`/`to`. These assertions cross the serialisation
// boundary the in-process `createCaller` tests never touch (real `Date`s there), which is
// exactly why the prod 400 slipped through a green suite.
const fromIso = '2026-08-11T06:19:47.703Z'
const toIso = '2026-08-11T12:19:47.703Z'

describe('listTrackerDebugLogsInputSchema over the wire', () => {
	it('coerces the client ISO strings into Dates', () => {
		const parsed = listTrackerDebugLogsInputSchema.parse({
			userId: 'user-1',
			from: fromIso,
			to: toIso,
		})
		expect(parsed.from).toBeInstanceOf(Date)
		expect(parsed.to).toBeInstanceOf(Date)
		expect(parsed.from.toISOString()).toBe(fromIso)
		expect(parsed.to.toISOString()).toBe(toIso)
	})

	it('rejects an unparseable date string', () => {
		expect(
			listTrackerDebugLogsInputSchema.safeParse({ userId: null, from: 'nope', to: toIso }).success,
		).toBe(false)
	})
})

describe('listDeviceDebugLogsInputSchema over the wire', () => {
	// Latent until now — no UI calls `deviceDebugLog.list` — but fixed before it gets a
	// caller so the same 400 can't reappear the day one is added.
	it('coerces the optional ISO strings into Dates when present', () => {
		const parsed = listDeviceDebugLogsInputSchema.parse({ from: fromIso, to: toIso })
		expect(parsed.from).toBeInstanceOf(Date)
		expect(parsed.to).toBeInstanceOf(Date)
		expect(parsed.from?.toISOString()).toBe(fromIso)
	})

	it('stays valid when the optional bounds are omitted', () => {
		const parsed = listDeviceDebugLogsInputSchema.parse({ userId: 'user-1' })
		expect(parsed.from).toBeUndefined()
		expect(parsed.to).toBeUndefined()
	})
})
