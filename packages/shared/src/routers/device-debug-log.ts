// Device debug-log router — the server receptacle for App
// Terrain's always-on diagnostic log, uploaded automatically on foreground.
// `ingest` is a `protectedProcedure` (authentication is what attaches the trace
// to someone; a non-authenticated client has nothing to upload), rate-limited and
// size-capped. The read is Instance-Manager-only, like `feedback` and the instance
// audit registry. The consultation screen and its audit entry, and the client that
// uploads, live elsewhere.
import { and, db, desc, deviceDebugLogs, eq, gte, lt, lte, or, sql, users } from '@faufil/db'
import {
	describeInterval,
	deviceDebugLogSchema,
	generateId,
	ingestDeviceDebugLogInputSchema,
	listDeviceDebugLogsInputSchema,
	listTrackerDebugLogsInputSchema,
	supervisionIntervalSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { protectedProcedure, router } from '../trpc'

// One process-wide limiter, keyed per-user inside. 10 uploads / minute / user:
// comfortably above the client's own ≤1/min cadence so ordinary
// retries pass, low enough that a looping client can't flood the receptacle —
// independent of the limit the client already imposes on itself.
const ingestLimiter = createRateLimiter({ windowMs: 60_000, max: 10 })

export const deviceDebugLogRouter = router({
	// Store one upload with its device + user context and the log sequence window it
	// covers. The uploader identity is the authenticated caller (never client-sent),
	// snapshotted denormalized onto the row so it survives the account's later deletion.
	ingest: protectedProcedure
		.use(rateLimitByUser(ingestLimiter))
		.input(ingestDeviceDebugLogInputSchema)
		.output(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const user = ctx.session.user
			const userLabel = user.name?.trim() || user.email || user.id

			const [row] = await db
				.insert(deviceDebugLogs)
				.values({
					id: generateId(),
					userId: user.id,
					userLabel,
					platform: input.platform,
					osVersion: input.osVersion ?? null,
					appVersion: input.appVersion,
					fromSeq: input.fromSeq,
					toSeq: input.toSeq,
					log: input.log,
				})
				.returning({ id: deviceDebugLogs.id })
			if (!row) throw new Error('device debug-log insert returned no row')

			return { id: row.id }
		}),

	// Instance-Manager-only read, filterable by uploader and by time window (both
	// optional and independent). Newest first. The half-open `[from, to)` window matches
	// the raw-frame drill-down's convention; an unset filter is simply not applied
	// (drizzle's `and()` drops `undefined` args).
	list: protectedProcedure
		.input(listDeviceDebugLogsInputSchema)
		.output(z.array(deviceDebugLogSchema))
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return db
				.select()
				.from(deviceDebugLogs)
				.where(
					and(
						input.userId ? eq(deviceDebugLogs.userId, input.userId) : undefined,
						input.from ? gte(deviceDebugLogs.createdAt, input.from) : undefined,
						input.to ? lt(deviceDebugLogs.createdAt, input.to) : undefined,
					),
				)
				.orderBy(desc(deviceDebugLogs.createdAt))
		}),

	// The read behind the Supervision drill-down: one Tracker, the panel's own
	// window, paged. Reading a named person's technical log is more intrusive than reading
	// their device info band, and falls under the same rule as the raw frames:
	// it is audited, with its own action code.
	listForTracker: protectedProcedure
		.input(listTrackerDebugLogsInputSchema)
		.output(
			z.object({
				rows: z.array(deviceDebugLogSchema),
				nextCursor: z.object({ createdAt: z.string(), id: z.string() }).nullable(),
				// The distinction the ticket insists on: "no upload ever" and "uploads, but
				// none in this window" call for opposite conclusions — the first means the
				// client never reported, the second means it did and this window is simply
				// quiet. A boolean rather than a second round-trip from the screen.
				hasAnyEver: z.boolean(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			// A user-less Tracker (a later possibility) has no uploader and therefore no
			// uploads: nothing to read, and nothing intrusive to audit.
			if (input.userId === null) return { rows: [], nextCursor: null, hasAnyEver: false }
			const userId = input.userId
			// Same shared schema as the raw-frames read: one control drives both, so one
			// definition of a valid interval.
			const interval = supervisionIntervalSchema.parse({ from: input.from, to: input.to })

			const cursor = input.cursor
				? { createdAt: new Date(input.cursor.createdAt), id: input.cursor.id }
				: null

			// Audited ONCE per open — the cursor-less first page. The sensitive act is
			// opening someone's technical log, not each step through it, exactly as the raw
			// frames decided. Fail-closed: `logInstanceAuditEvent` throws on write
			// failure, so a consultation that cannot be recorded serves nothing.
			if (!cursor) {
				const [tracker] = await db
					.select({ name: users.name })
					.from(users)
					.where(eq(users.id, userId))
				await logInstanceAuditEvent({
					actorUserId: ctx.session.user.id,
					origin: ctx.origin,
					// Its own code, not the frames' — the two consultations are different
					// acts and an auditor must be able to tell them apart.
					action: 'tracker.debugLog.viewed',
					targetType: 'tracker',
					targetId: userId,
					// The interval consulted, same reasoning as the raw-frames audit.
					description: `Consultation du journal de diagnostic de ${
						tracker?.name ?? 'Tracker sans utilisateur'
					} (${describeInterval(interval)})`,
					metadata: {
						userId,
						from: interval.from.toISOString(),
						to: interval.to.toISOString(),
					},
				})
			}

			const rows = await db
				.select()
				.from(deviceDebugLogs)
				.where(
					and(
						eq(deviceDebugLogs.userId, userId),
						gte(deviceDebugLogs.createdAt, interval.from),
						lte(deviceDebugLogs.createdAt, interval.to),
						// Keyset pagination on (createdAt desc, id desc) — a plain OFFSET would
						// skip or repeat rows as new uploads land mid-read, and uploads land
						// while an operator is reading precisely when something is wrong.
						cursor
							? or(
									lt(deviceDebugLogs.createdAt, cursor.createdAt),
									and(
										eq(deviceDebugLogs.createdAt, cursor.createdAt),
										lt(deviceDebugLogs.id, cursor.id),
									),
								)
							: undefined,
					),
				)
				.orderBy(desc(deviceDebugLogs.createdAt), desc(deviceDebugLogs.id))
				.limit(input.limit)

			// Only asked on the first page: it answers "has this Tracker ever reported",
			// which cannot change while paging through one window. On a later page it is
			// known true by construction — we only got a cursor because a previous page had
			// rows — and must not read as false just because this page came back empty.
			let hasAnyEver = rows.length > 0 || cursor !== null
			if (!cursor && rows.length === 0) {
				const [any] = await db
					.select({ one: sql<number>`1` })
					.from(deviceDebugLogs)
					.where(eq(deviceDebugLogs.userId, userId))
					.limit(1)
				hasAnyEver = any !== undefined
			}

			const last = rows.at(-1)
			return {
				rows,
				nextCursor:
					rows.length === input.limit && last
						? { createdAt: last.createdAt.toISOString(), id: last.id }
						: null,
				hasAnyEver,
			}
		}),
})
