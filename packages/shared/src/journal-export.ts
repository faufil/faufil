import type { LogEntryFilter } from '@faufil/domain'
import { logEntryKindSchema, logEntryLevelSchema } from '@faufil/domain'
import { z } from 'zod'

import { formatJournalPeriod } from './journal-time'

// `logEntry.exportEntries`'s own row shape, deliberately
// distinct from `log-entry.ts`'s own `rowSchema`: `list`'s INNER JOIN on `users`
// silently drops any entry whose `authorId` has gone null (an anonymized
// `system` entry), which is exactly the row an export must not lose.
// `author` is therefore nullable (`null` meaning "anonymized", resolved by the
// router), and never a live `users.name` lookup for a `manual` entry, whose
// `authorLabel` snapshot the Journal keeps nominative indefinitely.
export const journalExportRowSchema = z.object({
	id: z.string().uuid(),
	createdAt: z.date(),
	occurredAt: z.date().nullable(), // See `logEntrySchema.occurredAt`
	kind: logEntryKindSchema,
	level: logEntryLevelSchema.nullable(),
	targetLabel: z.string().nullable(),
	content: z.string(),
	author: z.string().nullable(),
})
export type JournalExportEntry = z.infer<typeof journalExportRowSchema>

// Input-only shape (packages/domain is reserved for another ticket's in-flight
// schema work) — announced by the caller purely so the trace records
// what was produced; the mutation's own behavior doesn't branch on it,
// rendering happens client-side.
export const journalExportFormatSchema = z.enum(['csv', 'xlsx', 'pdf'])
export type JournalExportFormat = z.infer<typeof journalExportFormatSchema>

// The human-readable text the export's own trace entry
// carries, same "free text, not a structured payload" shape as every other
// `system` entry's `description`. Every filter axis omitted (an unfiltered
// export) renders as just the format/count, matching `log-entry.ts`'s own
// `buildFilterCondition` "an all-empty filter behaves as if absent" contract.
export function describeJournalExport(
	format: JournalExportFormat,
	filter: LogEntryFilter | undefined,
	entryCount: number,
): string {
	const parts = [
		`Export du Journal (${format.toUpperCase()}, ${entryCount} entrée${entryCount === 1 ? '' : 's'}).`,
	]
	const period = formatJournalPeriod(filter)
	if (period) parts.push(period)
	if (filter?.levels && filter.levels.length > 0) {
		parts.push(`Gravité : ${filter.levels.join(', ')}.`)
	}
	if (filter?.kinds && filter.kinds.length > 0) parts.push(`Type : ${filter.kinds.join(', ')}.`)
	if (filter?.targetTypes && filter.targetTypes.length > 0) {
		parts.push(`Cible : ${filter.targetTypes.join(', ')}.`)
	}
	if (filter?.q) parts.push(`Recherche : « ${filter.q} ».`)
	return parts.join(' ')
}
