// Feedback router — the tester→operator submission path (v1
// ping-only). `submit` is a `protectedProcedure`: ANY authenticated User may send
// feedback (both apps are auth-gated, no anonymous submission), deliberately NOT
// `requireInstanceManager` — that guard belongs to the read/triage procedures (the
// Instance Manager inbox), which live elsewhere.
import { and, db, desc, eq, feedback, operations, organizations } from '@faufil/db'
import {
	type Feedback,
	feedbackAppSchema,
	feedbackKindSchema,
	feedbackPlatformSchema,
	feedbackSchema,
	feedbackStatusSchema,
	generateId,
	submitFeedbackInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { reportBackgroundFailure } from '../background-task'
import { operatorNotifier } from '../feedback-notify'
import { protectedProcedure, router } from '../trpc'

export const feedbackRouter = router({
	// Persist the submission as the system of record, then fire the best-effort
	// operator ping. The submitter identity is the authenticated caller (never
	// client-sent); the Operation/Organization `…Label`s are resolved server-side
	// and denormalized onto the row so it survives later deletion.
	submit: protectedProcedure
		.input(submitFeedbackInputSchema)
		.output(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const user = ctx.session.user
			const submitterLabel = user.name?.trim() || user.email || user.id

			// Best-effort label resolution: a stale/foreign/absent id yields a null
			// label, never an error — the id is still captured for later correlation.
			let operationLabel: string | null = null
			if (input.operationId) {
				const [op] = await db
					.select({ name: operations.name })
					.from(operations)
					.where(eq(operations.id, input.operationId))
				operationLabel = op?.name ?? null
			}
			let organizationLabel: string | null = null
			if (input.organizationId) {
				const [org] = await db
					.select({ name: organizations.name })
					.from(organizations)
					.where(eq(organizations.id, input.organizationId))
				organizationLabel = org?.name ?? null
			}

			// Tracker kind is DERIVED server-side (the server doesn't
			// trust a client classification), never read from the input. Best-effort until
			// ("everything is a tracker") gives a real per-submitter resolution: a
			// Field report comes from a human on a phone → `user`; a PC report has no
			// position-source tracker today → `null`.
			const trackerKind = input.app === 'field' ? ('user' as const) : null

			const [row] = await db
				.insert(feedback)
				.values({
					id: generateId(),
					kind: input.kind,
					body: input.body,
					app: input.app,
					platform: input.platform,
					trackerKind,
					appVersion: input.appVersion,
					osVersion: input.osVersion ?? null,
					deviceModel: input.deviceModel ?? null,
					deviceId: input.deviceId ?? null,
					userAgent: input.userAgent ?? null,
					route: input.route ?? null,
					locale: input.locale,
					submitterUserId: user.id,
					submitterLabel,
					operationId: input.operationId ?? null,
					operationLabel,
					organizationId: input.organizationId ?? null,
					organizationLabel,
					diagnosticLog: input.diagnosticLog ?? null,
				})
				.returning()
			if (!row) throw new Error('feedback insert returned no row')

			// Fire-and-forget: the row is stored, a down SMTP never fails the submit.
			const ids = { feedbackId: row.id }
			void operatorNotifier
				.notify(row as Feedback)
				.catch((error) => reportBackgroundFailure('feedback.notify-operator', ids, error))

			return { id: row.id }
		}),

	// The Instance Manager triage console (read/manage). All gated to
	// `requireInstanceManager` (feedback is a platform-level operator inbox, like the
	// instance audit log), never the Organization/Operation roles.

	// Inbox, filterable by kind/status/app/platform. Newest first.
	list: protectedProcedure
		.input(
			z.object({
				kind: feedbackKindSchema.optional(),
				status: feedbackStatusSchema.optional(),
				app: feedbackAppSchema.optional(),
				platform: feedbackPlatformSchema.optional(),
			}),
		)
		.output(z.array(feedbackSchema))
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			// drizzle's `and()` drops `undefined` args (and yields `undefined` when all are),
			// so an unset filter is simply absent — same idiom as instance-admin.ts.
			return db
				.select()
				.from(feedback)
				.where(
					and(
						input.kind ? eq(feedback.kind, input.kind) : undefined,
						input.status ? eq(feedback.status, input.status) : undefined,
						input.app ? eq(feedback.app, input.app) : undefined,
						input.platform ? eq(feedback.platform, input.platform) : undefined,
					),
				)
				.orderBy(desc(feedback.createdAt))
		}),

	// Full detail of one item (body + all captured context + the diagnostic log).
	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(feedbackSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const [row] = await db.select().from(feedback).where(eq(feedback.id, input.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	// Archive / un-archive an item (new ↔ archived).
	setStatus: protectedProcedure
		.input(z.object({ id: z.string().uuid(), status: feedbackStatusSchema }))
		.output(feedbackSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const [row] = await db
				.update(feedback)
				.set({ status: input.status })
				.where(eq(feedback.id, input.id))
				.returning()
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	// Stamp the GitHub issue number when the operator promotes an item by hand
	// (GitHub is where triage-by-promotion lands, not where raw input arrives).
	// Nullable so a mistaken promotion can be cleared.
	setGithubIssueNumber: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				githubIssueNumber: z.number().int().positive().nullable(),
			}),
		)
		.output(feedbackSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const [row] = await db
				.update(feedback)
				.set({ githubIssueNumber: input.githubIssueNumber })
				.where(eq(feedback.id, input.id))
				.returning()
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),
})
