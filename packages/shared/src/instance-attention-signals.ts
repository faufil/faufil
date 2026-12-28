// The "À traiter" encart of the instance admin Vue d'ensemble.
// Same thin-router split as `instance-stats.ts`: the router only gates and wires,
// every signal's condition and aggregation lives here. A closed list of six
// signal kinds, each rendering its own aggregate data (never the threshold that
// produced it) — a signal whose count is zero is simply absent from the
// returned array, so the client never has to special-case "zero".
import {
	and,
	assignments,
	authMembers,
	db,
	desc,
	eq,
	feedback,
	gte,
	isNull,
	lt,
	lte,
	operationOrganizations,
	operations,
	organizationProvisioningInvites,
	organizations,
	positions,
	sessions,
	sql,
	users,
} from '@faufil/db'
import {
	INACTIVE_USER_AFTER_DAYS,
	organizationTierSchema,
	resolveOrganizationProvisioningInviteStatus,
} from '@faufil/domain'
import { z } from 'zod'

import { computeServerLoadSignal, serverLoadSignalSchema } from './instance-attention-server-signal'
import { isLiveOrganization } from './live-organization'
import { freshnessTier, readTrackerFreshnessConfig } from './tracker-freshness'
import { notTrainingCharacterSql } from './training-characters'

// / Conséquences — named constants, not env vars: these describe a
// product-level reading ("14 jours sans Opération, c'est un démarrage manqué"),
// not an operational setting. If a real operator ever contests one, it becomes
// configurable then, not preemptively.
const ORG_WITHOUT_OPERATION_AFTER_DAYS = 14
const EXPIRED_INVITE_MAX_AGE_DAYS = 30

export const attentionSeveritySchema = z.enum(['high', 'medium', 'low'])
export type AttentionSeverity = z.infer<typeof attentionSeveritySchema>

export const attentionSignalSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('silentTrackers'),
		severity: z.literal('high'),
		count: z.number(),
		// One entry per ACTIVE Operation carrying at least one silent Tracker —
		// never a Tracker/User identifier (an Operation name and a
		// count aren't nominative).
		operations: z.array(z.object({ operationName: z.string(), count: z.number() })),
		// The oldest reception among the silent Trackers, null when every one of
		// them has never reported at all (nothing to date the silence from).
		oldestSilenceSince: z.date().nullable(),
	}),
	z.object({
		kind: z.literal('expiredOrgInvites'),
		severity: z.literal('high'),
		count: z.number(),
		// One per matching invite, oldest first — enough for "Émises les 01/09 et
		// 04/09" without exposing which Organization/email it targeted.
		issuedAt: z.array(z.date()),
		// What "Réémettre" pre-fills the creation dialog with — the most recently
		// expired invite ("de la plus récente").
		mostRecentInvite: z.object({ email: z.string(), tier: organizationTierSchema }),
	}),
	z.object({
		kind: z.literal('untreatedFeedback'),
		severity: z.literal('medium'),
		count: z.number(),
		bugCount: z.number(),
		oldestSince: z.date(),
	}),
	z.object({
		kind: z.literal('orgsWithoutOperation'),
		severity: z.literal('medium'),
		count: z.number(),
		organizations: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() })),
	}),
	z.object({
		kind: z.literal('inactiveUsers'),
		severity: z.literal('low'),
		// No id, no email, no name ("ne rend qu'un nombre") — this is
		// the one signal whose detail is a fixed sentence, carrying no per-user data.
		count: z.number(),
	}),
	serverLoadSignalSchema,
])
export type AttentionSignal = z.infer<typeof attentionSignalSchema>

async function computeSilentTrackersSignal(
	now: Date,
): Promise<Extract<AttentionSignal, { kind: 'silentTrackers' }> | null> {
	const { warningSeconds, silentSeconds } = readTrackerFreshnessConfig()

	// Latest frame per (operation, user, asset) by receipt order — same
	// DISTINCT ON idiom as instanceAdmin.listTrackerFreshness, trimmed to the
	// one column this signal actually needs.
	const latestByTracker = db
		.selectDistinctOn([positions.operationId, positions.userId, positions.assetId], {
			operationId: positions.operationId,
			userId: positions.userId,
			assetId: positions.assetId,
			lastReceivedAt: positions.receivedAt,
		})
		.from(positions)
		.orderBy(positions.operationId, positions.userId, positions.assetId, desc(positions.receivedAt))
		.as('latest_by_tracker_for_attention_signal')

	const rows = await db
		.select({
			operationId: operations.id,
			operationName: operations.name,
			lastReceivedAt: latestByTracker.lastReceivedAt,
		})
		.from(assignments)
		.innerJoin(
			operations,
			and(eq(operations.id, assignments.operationId), eq(operations.status, 'ACTIVE')),
		)
		.leftJoin(
			latestByTracker,
			and(
				eq(latestByTracker.operationId, assignments.operationId),
				eq(latestByTracker.userId, assignments.userId),
				eq(latestByTracker.assetId, assignments.assetId),
			),
		)
		.where(isNull(assignments.endedAt))

	const nowMs = now.getTime()
	const silentRows = rows.filter(
		(row) => freshnessTier(row.lastReceivedAt, nowMs, warningSeconds, silentSeconds) === 'silent',
	)
	if (silentRows.length === 0) return null

	const countByOperation = new Map<string, { operationName: string; count: number }>()
	let oldestSilenceSince: Date | null = null
	for (const row of silentRows) {
		const existing = countByOperation.get(row.operationId)
		countByOperation.set(row.operationId, {
			operationName: row.operationName,
			count: (existing?.count ?? 0) + 1,
		})
		if (row.lastReceivedAt && (!oldestSilenceSince || row.lastReceivedAt < oldestSilenceSince)) {
			oldestSilenceSince = row.lastReceivedAt
		}
	}

	return {
		kind: 'silentTrackers',
		severity: 'high',
		count: silentRows.length,
		operations: [...countByOperation.values()],
		oldestSilenceSince,
	}
}

async function computeExpiredOrgInvitesSignal(
	now: Date,
): Promise<Extract<AttentionSignal, { kind: 'expiredOrgInvites' }> | null> {
	const cutoff = new Date(now.getTime() - EXPIRED_INVITE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000)

	// A light SQL bound on the candidate set (the expiry window this signal
	// cares about) — `resolveOrganizationProvisioningInviteStatus` below is
	// still what decides "expired" (usedAt/revokedAt win over it), same
	// canonical resolver `organizationProvisioningInviteRouter.list` reads its
	// own status from, so this signal can't drift onto a second definition.
	const candidateRows = await db
		.select({
			email: organizationProvisioningInvites.email,
			tier: organizationProvisioningInvites.tier,
			expiresAt: organizationProvisioningInvites.expiresAt,
			usedAt: organizationProvisioningInvites.usedAt,
			revokedAt: organizationProvisioningInvites.revokedAt,
			createdAt: organizationProvisioningInvites.createdAt,
		})
		.from(organizationProvisioningInvites)
		.where(
			and(
				lt(organizationProvisioningInvites.expiresAt, now),
				gte(organizationProvisioningInvites.expiresAt, cutoff),
			),
		)
		.orderBy(desc(organizationProvisioningInvites.expiresAt))

	const rows = candidateRows.filter(
		(row) => resolveOrganizationProvisioningInviteStatus(row, now) === 'expired',
	)
	const [mostRecent] = rows
	if (!mostRecent) return null

	return {
		kind: 'expiredOrgInvites',
		severity: 'high',
		count: rows.length,
		issuedAt: rows.map((row) => row.createdAt).reverse(),
		mostRecentInvite: { email: mostRecent.email, tier: mostRecent.tier },
	}
}

async function computeUntreatedFeedbackSignal(): Promise<Extract<
	AttentionSignal,
	{ kind: 'untreatedFeedback' }
> | null> {
	const rows = await db
		.select({ kind: feedback.kind, createdAt: feedback.createdAt })
		.from(feedback)
		.where(eq(feedback.status, 'new'))

	if (rows.length === 0) return null

	const bugCount = rows.filter((row) => row.kind === 'bug').length
	const oldestSince = rows.reduce<Date>(
		(oldest, row) => (row.createdAt < oldest ? row.createdAt : oldest),
		rows[0].createdAt,
	)

	return {
		kind: 'untreatedFeedback',
		severity: 'medium',
		count: rows.length,
		bugCount,
		oldestSince,
	}
}

async function computeOrgsWithoutOperationSignal(
	now: Date,
): Promise<Extract<AttentionSignal, { kind: 'orgsWithoutOperation' }> | null> {
	const cutoff = new Date(now.getTime() - ORG_WITHOUT_OPERATION_AFTER_DAYS * 24 * 60 * 60 * 1000)

	// An Organization "has no Operation" when it holds no row in
	// `operation_organizations` at all — that table carries the owning
	// Organization too (operation.create inserts it there alongside every
	// participant), so this is the one join that answers "owns or
	// participates in", not "owns" alone.
	const rows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			memberCount: sql<number>`count(distinct ${authMembers.userId})`,
		})
		.from(organizations)
		.leftJoin(operationOrganizations, eq(operationOrganizations.organizationId, organizations.id))
		.leftJoin(
			authMembers,
			and(
				eq(authMembers.organizationId, organizations.betterAuthOrganizationId),
				eq(authMembers.membershipStatus, 'ACTIVE'),
			),
		)
		.where(
			and(
				isNull(operationOrganizations.id),
				lte(organizations.createdAt, cutoff),
				isLiveOrganization,
			),
		)
		.groupBy(organizations.id, organizations.name)

	if (rows.length === 0) return null

	return {
		kind: 'orgsWithoutOperation',
		severity: 'medium',
		count: rows.length,
		organizations: rows.map((row) => ({
			id: row.id,
			name: row.name,
			memberCount: Number(row.memberCount),
		})),
	}
}

async function computeInactiveUsersSignal(
	now: Date,
): Promise<Extract<AttentionSignal, { kind: 'inactiveUsers' }> | null> {
	const cutoff = new Date(now.getTime() - INACTIVE_USER_AFTER_DAYS * 24 * 60 * 60 * 1000)

	const rows = await db
		.select({ userId: users.id, lastSessionAt: sessions.createdAt })
		.from(users)
		.leftJoin(sessions, eq(sessions.userId, users.id))
		.where(and(eq(users.emailVerified, true), notTrainingCharacterSql()))
		.orderBy(desc(sessions.createdAt))

	// Grouped in JS, not SQL (`max()` + `having`) — the set of verified Users is
	// small enough on any real instance, and this avoids a second query shape
	// just for this one signal.
	const lastSessionByUser = new Map<string, Date | null>()
	for (const row of rows) {
		if (!lastSessionByUser.has(row.userId)) lastSessionByUser.set(row.userId, row.lastSessionAt)
	}

	let count = 0
	for (const lastSessionAt of lastSessionByUser.values()) {
		if (!lastSessionAt || lastSessionAt < cutoff) count++
	}

	if (count === 0) return null
	return { kind: 'inactiveUsers', severity: 'low', count }
}

export async function listAttentionSignals(now: Date = new Date()): Promise<AttentionSignal[]> {
	const [
		silentTrackers,
		expiredOrgInvites,
		untreatedFeedback,
		orgsWithoutOperation,
		inactiveUsers,
		serverLoad,
	] = await Promise.all([
		computeSilentTrackersSignal(now),
		computeExpiredOrgInvitesSignal(now),
		computeUntreatedFeedbackSignal(),
		computeOrgsWithoutOperationSignal(now),
		computeInactiveUsersSignal(now),
		computeServerLoadSignal(now),
	])

	// Sévérité puis décompte — a signal at
	// zero is already filtered out by each compute* above, never rendered.
	const severityWeight: Record<AttentionSeverity, number> = { high: 0, medium: 1, low: 2 }
	return [
		silentTrackers,
		expiredOrgInvites,
		untreatedFeedback,
		orgsWithoutOperation,
		inactiveUsers,
		serverLoad,
	]
		.filter((signal): signal is AttentionSignal => signal !== null)
		.sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity] || b.count - a.count)
}
