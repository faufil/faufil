import { and, db, eq, logEntries } from '@faufil/db'

import { waitFor } from './router-harness'

type LogCode = NonNullable<(typeof logEntries.$inferSelect)['code']>

// `logSystemEvent` is not awaited by the mutations: poll until the Journal holds at
// least one line with this code, then return the contents of those lines.
export function journalLinesOf(operationId: string, code: LogCode): Promise<string[]> {
	return waitFor(async () => {
		const rows = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))
		return rows.length > 0 ? rows.map((row) => row.content) : undefined
	})
}
