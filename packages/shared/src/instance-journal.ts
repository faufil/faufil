// `instanceAdmin.getOperationJournal`/`listRecentActions`: an Instance
// Manager's full, cross-Operation read of the Journal, no masking (a Message's full text
// included).
// This file owns the query logic, `instance-admin.ts` the `requireInstanceManager` +
// audit + wiring (same split as instance-operations.ts/instance-users.ts).
import { and, db, desc, eq, logEntries, lt, operations, organizations, sql, users } from '@faufil/db'
import {
	type LogEntryFilter,
	logEntryFilterSchema,
	logEntryKindSchema,
	logEntryLevelSchema,
	logEntryTargetTypeSchema,
	logEntryVisibilitySchema,
} from '@faufil/domain'
import { z } from 'zod'

import { buildNextCursor, keysetPage } from './db-helpers'
import { authorIsAgentSql } from './instance-journal-agent'
import { excludeCodesCondition, excludeCodesSchema } from './instance-journal-exclude'
import { formatJournalPeriod } from './journal-time'
import { profileImage } from './profile-image'
import { buildFilterCondition } from './routers/log-entry'

export const instanceJournalCursorSchema = z.object({ createdAt: z.string(), id: z.string() })

// Shared entry shape for both read models. `authorId`/`authorName` nullable: LEFT joined on
// `users`, so an anonymized `system` entry still reaches the Instance Manager, as in
// `logEntry.exportEntries`. `authorName` is the `authorLabel` snapshot of a `manual`
// entry, the live `users.name` of a `system` one, `null` once anonymized.
export const instanceJournalEntrySchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	authorId: z.string().nullable(),
	authorName: z.string().nullable(),
	authorImage: z.string().nullable(), // Through profileImage(); null once anonymized
	authorIsAgent: z.boolean(), // The Agent badge and robot; false once anonymized
	kind: logEntryKindSchema,
	content: z.string(),
	visibility: logEntryVisibilitySchema,
	targetType: logEntryTargetTypeSchema.nullable(),
	targetId: z.string().uuid().nullable(),
	targetLabel: z.string().nullable(),
	code: z.string().nullable(),
	level: logEntryLevelSchema.nullable(),
	createdAt: z.date(),
})

const journalSelectColumns = {
	id: logEntries.id,
	operationId: logEntries.operationId,
	authorId: logEntries.authorId,
	authorLabel: logEntries.authorLabel,
	liveAuthorName: users.name,
	liveAuthorImage: users.image,
	authorIsAgent: authorIsAgentSql(),
	kind: logEntries.kind,
	content: logEntries.content,
	visibility: logEntries.visibility,
	targetType: logEntries.targetType,
	targetId: logEntries.targetId,
	targetLabel: logEntries.targetLabel,
	code: logEntries.code,
	level: logEntries.level,
	createdAt: logEntries.createdAt,
}

type JournalEntry = z.infer<typeof instanceJournalEntrySchema>
type JournalRow = Omit<JournalEntry, 'authorName' | 'authorImage'> & {
	authorLabel: string | null
	liveAuthorName: string | null
	liveAuthorImage: string | null
}

// The photo follows the name: none once the author is anonymized.
function journalEntryOf(row: JournalRow): JournalEntry {
	const { authorLabel, liveAuthorName, liveAuthorImage, ...entry } = row
	const authorName = row.kind === 'manual' ? authorLabel : liveAuthorName
	const authorImage = authorName === null ? null : profileImage(liveAuthorImage)
	return { ...entry, authorName, authorImage }
}

export const instanceOperationJournalInputSchema = z.object({
	operationId: z.string().uuid(),
	filter: logEntryFilterSchema.optional(),
	limit: z.number().int().min(1).max(100).default(50),
	cursor: instanceJournalCursorSchema.nullish(),
})

export const instanceOperationJournalOutputSchema = z.object({
	rows: z.array(instanceJournalEntrySchema),
	nextCursor: instanceJournalCursorSchema.nullable(),
})

// The Operation's own name + owning Organization — resolved once per opening,
// for the audit description/metadata on the cursor-less first page only, never
// per row (every row of `listInstanceOperationJournal` already belongs to this
// one Operation). `null` fields mean the Operation itself no longer exists;
// the journal query below still runs (it just returns no rows for a
// nonexistent operationId), matching the read-only, best-effort shape of the
// rest of this router.
export async function findOperationJournalContext(operationId: string): Promise<{
	operationName: string | null
	organizationId: string | null
	organizationName: string | null
}> {
	const [row] = await db
		.select({
			operationName: operations.name,
			organizationId: operations.owningOrganizationId,
			organizationName: organizations.name,
		})
		.from(operations)
		.leftJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.where(eq(operations.id, operationId))
	return row ?? { operationName: null, organizationId: null, organizationName: null }
}

// The complete per-Operation Journal: no visibility filter
// (unlike `logEntry.list`, this is the full register, not an audience
// reconstruction) and no 200-row cap, cursor-paginated instead. Same filter
// axes as the normal read (`logEntryFilterSchema`, `buildFilterCondition`
// shared with `logEntry.ts` so the two can't drift on what a filter means).
export async function listInstanceOperationJournal(
	input: z.infer<typeof instanceOperationJournalInputSchema>,
): Promise<z.infer<typeof instanceOperationJournalOutputSchema>> {
	const cursor = input.cursor
	const filterCondition = buildFilterCondition(input.filter)

	const rows = await db
		.select({
			...journalSelectColumns,
			createdAtCursor: sql<string>`${logEntries.createdAt}::text`,
		})
		.from(logEntries)
		.leftJoin(users, eq(users.id, logEntries.authorId))
		.where(
			and(
				eq(logEntries.operationId, input.operationId),
				filterCondition,
				cursor
					? keysetPage(
							sql`${logEntries.createdAt} < ${cursor.createdAt}::timestamptz`,
							sql`${logEntries.createdAt} = ${cursor.createdAt}::timestamptz`,
							lt(logEntries.id, cursor.id),
						)
					: undefined,
			),
		)
		.orderBy(desc(logEntries.createdAt), desc(logEntries.id))
		.limit(input.limit)

	return {
		rows: rows.map(journalEntryOf),
		nextCursor: buildNextCursor(rows, input.limit, (last) => ({
			createdAt: last.createdAtCursor,
			id: last.id,
		})),
	}
}

export const instanceRecentActionsInputSchema = z.object({
	filter: logEntryFilterSchema.optional(),
	excludeCodes: excludeCodesSchema,
	limit: z.number().int().min(1).max(100).default(50),
	cursor: instanceJournalCursorSchema.nullish(),
})

export const instanceRecentActionEntrySchema = instanceJournalEntrySchema.extend({
	operationName: z.string(),
	organizationId: z.string().nullable(),
	organizationName: z.string().nullable(),
})

export const instanceRecentActionsOutputSchema = z.object({
	rows: z.array(instanceRecentActionEntrySchema),
	nextCursor: instanceJournalCursorSchema.nullable(),
})

// The "qu'est-ce qui bouge en ce moment" flow: the
// instance's most recent Journal entries across every Operation, reverse
// chronological, each carrying its own Operation and owning Organization.
// `innerJoin` on `operations` is safe (never drops a row): `log_entries.
// operation_id` cascades on Operation delete, so a log entry never outlives
// its Operation.
export async function listInstanceRecentActions(
	input: z.infer<typeof instanceRecentActionsInputSchema>,
): Promise<z.infer<typeof instanceRecentActionsOutputSchema>> {
	const cursor = input.cursor
	const filterCondition = buildFilterCondition(input.filter)

	const rows = await db
		.select({
			...journalSelectColumns,
			operationName: operations.name,
			organizationId: operations.owningOrganizationId,
			organizationName: organizations.name,
			createdAtCursor: sql<string>`${logEntries.createdAt}::text`,
		})
		.from(logEntries)
		.innerJoin(operations, eq(operations.id, logEntries.operationId))
		.leftJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.leftJoin(users, eq(users.id, logEntries.authorId))
		.where(
			and(
				filterCondition,
				excludeCodesCondition(input.excludeCodes),
				cursor
					? keysetPage(
							sql`${logEntries.createdAt} < ${cursor.createdAt}::timestamptz`,
							sql`${logEntries.createdAt} = ${cursor.createdAt}::timestamptz`,
							lt(logEntries.id, cursor.id),
						)
					: undefined,
			),
		)
		.orderBy(desc(logEntries.createdAt), desc(logEntries.id))
		.limit(input.limit)

	return {
		rows: rows.map((row) => ({
			...journalEntryOf(row),
			operationName: row.operationName,
			organizationId: row.organizationId,
			organizationName: row.organizationName,
		})),
		nextCursor: buildNextCursor(rows, input.limit, (last) => ({
			createdAt: last.createdAtCursor,
			id: last.id,
		})),
	}
}

// Shared by both consultation descriptions below — one line per active filter
// axis, saying what happened as well as that it did, like the raw-frame drill-down's
// own `describeInterval`-driven description and `describeJournalExport`'s
// filter summary, kept separate from that one since the two render
// different surfaces (an export's own trace vs. a platform-level
// consultation) and must not drift into meaning the same call site.
function describeFilterParts(filter: LogEntryFilter | undefined): string[] {
	if (!filter) return []
	const parts: string[] = []
	const period = formatJournalPeriod(filter)
	if (period) parts.push(period)
	if (filter.levels && filter.levels.length > 0)
		parts.push(`Gravité : ${filter.levels.join(', ')}.`)
	if (filter.kinds && filter.kinds.length > 0) parts.push(`Type : ${filter.kinds.join(', ')}.`)
	if (filter.targetTypes && filter.targetTypes.length > 0) {
		parts.push(`Cible : ${filter.targetTypes.join(', ')}.`)
	}
	if (filter.q) parts.push(`Recherche : « ${filter.q} ».`)
	return parts
}

// The audit description for opening an Operation's full
// Journal: names the Operation, its owning Organization and every filter axis
// in play, per the ticket's explicit "de quoi, pas seulement que" requirement.
export function describeOperationJournalConsultation(
	operationName: string | null,
	organizationName: string | null,
	filter: LogEntryFilter | undefined,
): string {
	const operation = operationName ?? 'Opération inconnue'
	const organization = organizationName ?? 'Organisation inconnue'
	return [
		`Consultation du Journal de l'Opération « ${operation} » (${organization}).`,
		...describeFilterParts(filter),
	].join(' ')
}

// The "actions récentes" flow spans every Operation, so
// its description names the window consulted (page size + filters) instead of
// a single Operation, per the ticket's own instruction ("la description
// nommant la fenêtre plutôt qu'une Opération").
export function describeRecentActionsConsultation(
	filter: LogEntryFilter | undefined,
	limit: number,
): string {
	return [
		`Consultation du flux des actions récentes (${limit} dernières entrées, toutes Opérations).`,
		...describeFilterParts(filter),
	].join(' ')
}
