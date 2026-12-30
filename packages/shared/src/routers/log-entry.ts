import {
	type SQL,
	and,
	db,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNull,
	logEntries,
	lte,
	operationMembers,
	or,
	sql,
	users,
} from '@faufil/db'
import {
	INTERNET_ORIGIN,
	type LogEntryFilter,
	createLogEntryInputSchema,
	dataOriginSchema,
	generateId,
	logEntryFilterSchema,
	logEntrySchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { requireRow } from '../db-helpers'
import {
	type JournalExportEntry,
	describeJournalExport,
	journalExportFormatSchema,
	journalExportRowSchema,
} from '../journal-export'
import { countOpenSubscription } from '../navis-metrics'
import { withAuthorImage, withoutProfileImages } from '../profile-image'
import { journalConditionForUser } from '../public-link-layer-scope'
import { realtimeEventBus } from '../realtime-events'
import { withOrigins } from '../record-origin-read'
import { logEntrySelectColumns, logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import { isPublicLinkServiceUser } from './message-attachment-rows'

// Also returns the row (for `viewer.organizationId`), unlike message.ts's own check.
async function requireOperationMember(userId: string, operationId: string) {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	if (!member) throw new TRPCError({ code: 'FORBIDDEN' })
	return member
}

const rowSchema = logEntrySchema.extend({
	authorName: z.string(),
	authorImage: z.string().nullable(),
	origin: dataOriginSchema, // Of what it records: internet, SMS or beacon
})

// `logEntryTime` in SQL: when the entry happened. Served by
// `log_entries_operation_occurred_idx`.
export const entryTime = sql`coalesce(${logEntries.occurredAt}, ${logEntries.createdAt})`

// Shared by `list` and `subscribe`'s per-event re-check, so the live subscription
// can't drift from the polled query's own visibility rules.
//
// `OPERATION` and `PUBLIC` are both "at least every Operation member can see
// this" from a member's own point of view — this codebase has no
// external-observer-facing endpoint yet that would need to tell the two
// apart (the `PUBLIC` tier is kept for parity with Broadcast, unused
// by any event type in this initial pass). `ORGANIZATION` narrows to the
// entry's author's *current* organization within this Operation.
export function buildVisibilityCondition(viewerOrganizationId: string | null): SQL | undefined {
	const widelyVisible = or(
		eq(logEntries.visibility, 'OPERATION'),
		eq(logEntries.visibility, 'PUBLIC'),
	)
	// An org-less viewer (Admin/Observer with no organizationId, per
	// operation-member's own nullable-organizationId precedent) can never
	// match an `ORGANIZATION`-scoped entry — `eq(column, null)` isn't valid
	// SQL comparison, so this is spelled out rather than passed through.
	if (!viewerOrganizationId) return widelyVisible
	return or(widelyVisible, eq(operationMembers.organizationId, viewerOrganizationId))
}

// The SQL translation of `logEntryFilterSchema`, applied inside the same `where`
// as `buildVisibilityCondition` (never in place of it, never after it in a way that
// could widen what a caller sees — visibility is combined with `and`, filters can only
// narrow further). Undefined input, or a filter with every axis omitted, returns
// `undefined`: `and()` drops it, so an unfiltered call produces exactly the same query
// as before this ticket. `matchesLogEntryFilter` in `@faufil/domain` is this same
// predicate's client-side twin — keep the two in agreement on every axis. Exported
// so `instance-journal.ts` applies the same semantics, dates included.
export function buildFilterCondition(filter: LogEntryFilter | undefined): SQL | undefined {
	if (!filter) return undefined
	const conditions: (SQL | undefined)[] = []

	if (filter.levels && filter.levels.length > 0) {
		const levelMatch = inArray(logEntries.level, filter.levels)
		conditions.push(filter.includeNoLevel ? or(levelMatch, isNull(logEntries.level)) : levelMatch)
	}
	if (filter.kinds && filter.kinds.length > 0) {
		conditions.push(inArray(logEntries.kind, filter.kinds))
	}
	if (filter.targetTypes && filter.targetTypes.length > 0) {
		const targetMatch = inArray(logEntries.targetType, filter.targetTypes)
		conditions.push(
			filter.includeNoTarget ? or(targetMatch, isNull(logEntries.targetType)) : targetMatch,
		)
	}
	if (filter.from) conditions.push(gte(entryTime, filter.from))
	if (filter.to) conditions.push(lte(entryTime, filter.to))
	if (filter.q) {
		conditions.push(
			or(
				ilike(logEntries.content, `%${filter.q}%`),
				ilike(logEntries.targetLabel, `%${filter.q}%`),
			),
		)
	}

	return conditions.length > 0 ? and(...conditions) : undefined
}

export const logEntryRouter = router({
	// Same plain Operation-Role gate as Zone/POI (`requireOperationRole`, not
	// `requireOperationEditScope`) — a log entry's "emitting organization" is
	// the author's own membership organization, not a separate resource with
	// its own organizationId to scope against, so there's nothing for the
	// Team/Asset-style org-scoped gate to check here.
	//
	// Always `kind: 'manual'` — `createLogEntryInputSchema` only ever accepts
	// `ORGANIZATION`/`OPERATION` (never `PUBLIC`), a manual entry has no
	// addressed target to be external to. Emits on the shared
	// realtime channel so an already-open Journal panel appends it live,
	// mirroring `kind: 'system'`'s own emission in `logSystemEvent` below.
	create: protectedProcedure
		.input(createLogEntryInputSchema)
		.output(rowSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])

			const id = generateId()
			await db.insert(logEntries).values({
				id,
				operationId: input.operationId,
				authorId: ctx.session.user.id,
				// Snapshot of the author's name, taken now and
				// never refreshed, on `manual` entries only. The retention rule
				// keeps a deliberate human narrative nominative indefinitely; once the
				// `users` row is deleted, `authorId` goes null (ON DELETE SET NULL)
				// and this column is the only thing left carrying the name. `system`
				// entries deliberately have none — their null author *is* their
				// anonymization. Same no-FK snapshot shape as `targetLabel`.
				authorLabel: ctx.session.user.name,
				kind: 'manual',
				content: input.content,
				visibility: input.visibility,
				// Optional operator-chosen severity; omitted ⇒ null.
				level: input.level ?? null,
			})

			const [insertedRow] = await db
				.select(logEntrySelectColumns)
				.from(logEntries)
				.innerJoin(users, eq(users.id, logEntries.authorId))
				.where(eq(logEntries.id, id))
			const row = { ...withAuthorImage(requireRow(insertedRow)), origin: INTERNET_ORIGIN }
			realtimeEventBus.emit('event', { type: 'logEntry.created', ...row })
			return row
		}),

	// Open to any Operation member (communication/reading, not a structural
	// edit — same "any role" precedent as message.ts), filtered by visibility:
	// `OPERATION`/`PUBLIC` entries are visible to everyone, `ORGANIZATION`
	// entries only to members of the entry's own author's organization. That
	// organization is resolved per-row from the author's *current*
	// operationMembers row, not a column stored on the entry itself — there's
	// no separate "emitting organization" concept beyond who wrote it.
	//
	// LEFT (not inner) join, and the visibility check runs in the SQL `where`
	// rather than a post-query JS filter: an `operationMembers` row is
	// hard-deleted when its member is removed from the Operation
	// (operation-member.ts's `remove`), and an inner join keyed on that row
	// would silently drop every entry — `OPERATION`/`PUBLIC` ones included —
	// the moment their author leaves, which is exactly the "entries quietly
	// disappear" failure a Journal must never have. With a
	// left join, a departed author's `ORGANIZATION` entries fail closed (no
	// organization left to match against) but wider entries stay visible
	// regardless.
	// `filter` is optional and, when present, every one of its axes is too
	// (`logEntryFilterSchema`): a caller that omits it, or sends `{}`, gets exactly the
	// same 200-row query this procedure ran before this ticket. Filters apply in SQL,
	// combined with the visibility condition, before the `limit(200)` — so on an
	// Operation whose window is saturated with `FIELD_DEVICE_HEARTBEAT` entries, a
	// filter like `kinds: ['manual']` still reaches older manual entries outside that
	// saturated window instead of just filtering within it.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), filter: logEntryFilterSchema.optional() }))
		.output(z.array(rowSchema))
		.query(async ({ ctx, input }) => {
			const viewer = await requireOperationMember(ctx.session.user.id, input.operationId)
			const visibilityCondition = buildVisibilityCondition(viewer.organizationId)
			const filterCondition = buildFilterCondition(input.filter)
			const layerCondition = await journalConditionForUser(ctx.session.user.id, input.operationId)
			const hideImages = await isPublicLinkServiceUser(ctx.session.user.id)

			const rows = await db
				.select(logEntrySelectColumns)
				.from(logEntries)
				.innerJoin(users, eq(users.id, logEntries.authorId))
				.leftJoin(
					operationMembers,
					and(
						eq(operationMembers.userId, logEntries.authorId),
						eq(operationMembers.operationId, logEntries.operationId),
					),
				)
				.where(
					and(
						eq(logEntries.operationId, input.operationId),
						visibilityCondition,
						filterCondition,
						layerCondition,
					),
				)
				// most-recent first, newest at the top of the Journal panel.
				// By when it happened: a message held offline sits at its writing.
				.orderBy(desc(entryTime), desc(logEntries.createdAt))
				.limit(200)
			return withOrigins(rows.map((row) => withAuthorImage(row, hideImages)))
		}),

	// Live delivery for an already-open Journal panel, both kinds
	// interleaved (mirrors `broadcast.ts`'s `subscribeMine`: NOT exposed raw
	// via the shared `realtime.subscribe` channel, since Journal visibility is
	// a real authorization boundary like Broadcast's, not a plain operationId
	// filter like Position/Message). Re-resolves the viewer's own membership
	// and re-checks the specific entry's visibility on every event — not
	// cached from a check made once at subscribe time — since the viewer's
	// organization (or membership itself) can change while the connection
	// stays open, same reasoning as broadcast.ts's per-event re-resolution.
	// A viewer who stops being a member simply stops receiving further
	// entries (silently skipped, connection stays open) rather than the
	// subscription erroring out mid-stream.
	//
	// Deliberately no membership check *before* this loop starts: an
	// `await` ahead of the first `yield` can reject before the SSE connection
	// is even established, which browsers then report as a generic (and
	// misleading) CORS failure regardless of the real cause. A caller who was
	// never a member of this Operation reaches the exact same fail-silent
	// path the loop already has for one who *stops* being a member mid-stream
	// (the `if (!viewer) continue` below) — one fewer case to special-case,
	// as well as a workaround for the misleading browser error.
	subscribe: protectedProcedure.input(z.object({ operationId: z.string().uuid() })).subscription(
		countOpenSubscription(async function* ({ ctx, input, signal }) {
			// Not awaited before the loop (see the first-`yield` note above): awaited per visible event.
			const hideImages = isPublicLinkServiceUser(ctx.session.user.id)
			for await (const event of realtimeEventBus.iterate('event')) {
				if (signal?.aborted) return // A client that left is a normal end, not an error
				if (event.type !== 'logEntry.created') continue
				if (event.operationId !== input.operationId) continue

				const [viewer] = await db
					.select()
					.from(operationMembers)
					.where(
						and(
							eq(operationMembers.operationId, input.operationId),
							eq(operationMembers.userId, ctx.session.user.id),
						),
					)
				if (!viewer) continue

				const visibilityCondition = buildVisibilityCondition(viewer.organizationId)
				// re-read per event: a Calque's default visibility can change.
				const layerCondition = await journalConditionForUser(ctx.session.user.id, input.operationId)
				const [visible] = await db
					.select({ id: logEntries.id })
					.from(logEntries)
					.leftJoin(
						operationMembers,
						and(
							eq(operationMembers.userId, logEntries.authorId),
							eq(operationMembers.operationId, logEntries.operationId),
						),
					)
					.where(and(eq(logEntries.id, event.id), visibilityCondition, layerCondition))
				if (visible) yield withoutProfileImages(event, await hideImages)
			}
		}),
	),

	// The one door that renders a *complete* Journal extract, no
	// `limit(200)` like `list` above: reserved to Admin/Éditeur (narrower than
	// `list`'s "any member" — an unpaginated dump of everything a member is owed
	// to see on screen is the kind of bulk access the role model treats as a
	// management action, not plain reading), and it traces itself in the same
	// call. There is deliberately no other path that produces a complete extract,
	// so the trace can't be bypassed by mis-using `list` with a wide-enough
	// filter — `list` stays capped at 200 rows regardless of `filter`.
	exportEntries: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				filter: logEntryFilterSchema.optional(),
				format: journalExportFormatSchema,
			}),
		)
		.output(z.array(journalExportRowSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			const viewer = await requireOperationMember(ctx.session.user.id, input.operationId)
			const visibilityCondition = buildVisibilityCondition(viewer.organizationId)
			const filterCondition = buildFilterCondition(input.filter)

			// LEFT (not inner) join on `users`, unlike `list`'s `logEntrySelectColumns`: an
			// export must include a `system` entry whose `authorId` has gone null
			// (account anonymization) rather than silently dropping it the way the
			// inner join above does.
			const rows = await db
				.select({
					id: logEntries.id,
					createdAt: logEntries.createdAt,
					occurredAt: logEntries.occurredAt,
					kind: logEntries.kind,
					level: logEntries.level,
					targetLabel: logEntries.targetLabel,
					content: logEntries.content,
					authorLabel: logEntries.authorLabel,
					liveAuthorName: users.name,
				})
				.from(logEntries)
				.leftJoin(users, eq(users.id, logEntries.authorId))
				.leftJoin(
					operationMembers,
					and(
						eq(operationMembers.userId, logEntries.authorId),
						eq(operationMembers.operationId, logEntries.operationId),
					),
				)
				.where(
					and(eq(logEntries.operationId, input.operationId), visibilityCondition, filterCondition),
				)
				.orderBy(desc(entryTime), desc(logEntries.createdAt))

			const entries: JournalExportEntry[] = rows.map((row) => ({
				id: row.id,
				createdAt: row.createdAt,
				occurredAt: row.occurredAt,
				kind: row.kind,
				level: row.level,
				targetLabel: row.targetLabel,
				content: row.content,
				// `manual`: the permanent `authorLabel` snapshot, never the live (and
				// possibly since-changed or since-deleted) `users.name` — this is what
				// keeps a manual entry nominative indefinitely regardless of what
				// happens to the account afterward. `system`: the live
				// name while still attributable, `null` once anonymized. Neither branch
				// ever invents a name.
				author: row.kind === 'manual' ? row.authorLabel : row.liveAuthorName,
			}))

			// Deviates from `logSystemEvent`'s usual "never awaited" contract
			// (see the comment on that function below): everywhere else the Journal
			// write is incidental to the mutation it records, but here it *is* the
			// point of the mutation: the trace must have been
			// attempted before the extract is handed back, not raced against it.
			// `logSystemEvent` still never throws (catches and logs internally), so
			// this can't turn a tracing hiccup into a failed export.
			await logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'JOURNAL_EXPORTED',
				description: describeJournalExport(input.format, input.filter, entries.length),
				visibility: 'OPERATION',
			})

			return entries
		}),
})
