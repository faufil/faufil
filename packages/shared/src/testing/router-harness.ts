// Shared fixture/polling harness for `packages/shared/src/routers/*.integration.test.ts`.
//
// Extracted from the former `router.integration.test.ts` monolith: every
// colocated router integration test built its own signUpAndAuthenticate /
// createOrganizationAs / createOperationWithAssetAs, sometimes several slightly
// different copies of the same fixture. This is the one source of truth.
import {
	auth,
	authMembers,
	db,
	eq,
	operationOrganizations,
	poiAssignmentRoutes,
	sessions,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import type { Session, User } from 'better-auth'

import type { RealtimeEvent } from '../realtime-events'
import { appRouter } from '../router'
import { createCallerFactory } from '../trpc'
import type { Context } from '../trpc-context'

export const createCaller = createCallerFactory(appRouter)

export const anonymousCtx: Context = { session: null }

// The drill-down now reads over an explicit interval instead of a 1/6/24h window.
// These suites still think in "the last N hours", so the intent stays readable here while
// the procedures receive real bounds.
export function lastHours(hours: number): { from: Date; to: Date } {
	const to = new Date(Date.now() + 60_000)
	return { from: new Date(to.getTime() - hours * 3_600_000), to }
}

// Position recompute happens asynchronously off the MQTT publish — polls
// until `fn` returns a truthy value or `timeoutMs` elapses.
export async function waitFor<T>(fn: () => Promise<T | undefined>, timeoutMs = 3000): Promise<T> {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		const result = await fn()
		if (result) return result
		await new Promise((resolve) => setTimeout(resolve, 50))
	}
	throw new Error('waitFor timed out')
}

// A (re)computation always appends a transient `computing` row before
// ever calling the RoutingProvider, then the terminal one once it resolves
// (poi-assignment.ts's `computeAndStorePoiAssignmentRoute`). Polls past the
// `computing` row and returns every route currently stored for this POI
// Assignment once at least one terminal one exists — asserting on "the route"
// right after a mutation resolves would otherwise race that placeholder.
export async function waitForTerminalRoute(poiAssignmentId: string) {
	return waitFor(async () => {
		const rows = await db
			.select()
			.from(poiAssignmentRoutes)
			.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
		return rows.some((row) => row.status !== 'computing') ? rows : undefined
	})
}

// Convenience wrapper over `waitForTerminalRoute` for the common case of
// wanting just the one terminal row, not the full list.
export async function waitForFinalRoute(poiAssignmentId: string) {
	const rows = await waitForTerminalRoute(poiAssignmentId)
	const route = rows.find((row) => row.status !== 'computing')
	if (!route) throw new Error('unreachable — waitForTerminalRoute guarantees a terminal row')
	return route
}

// `realtime.subscribe` is a raw, multi-type channel — real clients dispatch on
// `event.type` and ignore the rest (realtime.ts's own comment).
// Fire-and-forget `logSystemEvent` calls (e.g. from `asset.create`, used by
// `createOperationWithAssetAs` in almost every fixture here) can legitimately
// land a `logEntry.created` event on the shared bus ahead of whatever a test
// is actually waiting for, so tests must filter by type too rather than
// assuming the very next event is the right one.
export async function nextEventOfType<T extends RealtimeEvent['type']>(
	iterator: AsyncIterator<RealtimeEvent>,
	type: T,
): Promise<Extract<RealtimeEvent, { type: T }>> {
	for (let i = 0; i < 10; i++) {
		const { value } = await iterator.next()
		if (value?.type === type) return value as Extract<RealtimeEvent, { type: T }>
	}
	throw new Error(`nextEventOfType: no '${type}' event received after 10 tries`)
}

export async function signUpAndAuthenticate(): Promise<{ userId: string; ctx: Context }> {
	const email = `router-test-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Router Test User' },
	})
	const [session] = await db
		.select()
		.from(sessions)
		.where(eq(sessions.userId, signUpResult.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')

	return {
		userId: signUpResult.user.id,
		ctx: {
			session: {
				session: session as unknown as Session,
				user: signUpResult.user as unknown as User,
			},
		},
	}
}

export async function createOrganizationAs(ctx: Context) {
	const caller = createCaller(ctx)
	return caller.organization.create({ name: 'Router Test Org', tag: `RT-${crypto.randomUUID()}` })
}

// A Team or an Asset only belongs to an Organization taking part in the Operation.
export async function createParticipatingOrganizationAs(ctx: Context, operationId: string) {
	const organization = await createOrganizationAs(ctx)
	await db
		.insert(operationOrganizations)
		.values({ id: generateId(), operationId, organizationId: organization.id })
	return organization
}

// Not one of the routers under test — a raw insert onto Better Auth's own
// `authMembers` table, the fixture shortcut every Organization-role test
// needs to seed a second member without going through the invitation flow.
export async function addOrganizationMember(
	betterAuthOrganizationId: string,
	userId: string,
	role: 'ADMIN' | 'EDITOR' | 'MEMBER',
): Promise<void> {
	await db.insert(authMembers).values({
		id: crypto.randomUUID(),
		organizationId: betterAuthOrganizationId,
		userId,
		role: 'member',
		organizationRole: role,
		membershipStatus: 'ACTIVE',
		createdAt: new Date(),
	})
}

// operation.create copies the owning Organization's Asset/POI Type templates
// (seeded by organization.create) into this Operation's own — every test
// Operation always has at least one of each to pick from.
export async function defaultAssetTypeId(ctx: Context, operationId: string): Promise<string> {
	const [assetType] = await createCaller(ctx).assetType.list({ operationId })
	if (!assetType) throw new Error('no assetType seeded for operation')
	return assetType.id
}

export async function defaultPoiTypeId(ctx: Context, operationId: string): Promise<string> {
	const [poiType] = await createCaller(ctx).poiType.list({ operationId })
	if (!poiType) throw new Error('no poiType seeded for operation')
	return poiType.id
}

// Same copy-through precedent as the two helpers above — operation.create
// copies the owning Organization's Zone Type templates into this Operation's own.
export async function defaultZoneTypeId(ctx: Context, operationId: string): Promise<string> {
	const [zoneType] = await createCaller(ctx).zoneType.list({ operationId })
	if (!zoneType) throw new Error('no zoneType seeded for operation')
	return zoneType.id
}

// Operation + Asset ready to be assigned/reported against — the creator is Operation
// Admin by construction (operation.create), so `ctx` can assign/unassign freely.
export async function createOperationWithAssetAs(ctx: Context, organizationId: string) {
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Position Test Op',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const activeStatus = statuses.find((s) => s.code === 'active')
	if (!activeStatus) throw new Error('active status not seeded')
	const asset = await caller.asset.create({
		name: 'Ambulance 1',
		assetTypeId: await defaultAssetTypeId(ctx, operation.id),
		organizationId,
		operationId: operation.id,
		statusId: activeStatus.id,
	})
	return { operation, asset }
}
