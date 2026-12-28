import { and, db, eq, logEntries } from '@faufil/db'
import { expect } from 'vitest'

import { waitFor } from './router-harness'

export const tourEntries = (operationId: string) =>
	db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, 'TOUR_UPDATED')))

// `logSystemEvent` is not awaited by the gestures: poll until the Journal holds `count`
// Tournée entries (exact, so a stray extra entry still fails).
export async function expectTourEntries(operationId: string, count: number) {
	let last = -1
	try {
		await waitFor(async () => {
			last = (await tourEntries(operationId)).length
			return last === count ? true : undefined
		})
	} catch {
		expect(last).toBe(count)
	}
}
