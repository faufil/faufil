// Rejeu d'un Suivi. Les données de test sont inventées.
import {
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	logEntries,
	pool,
	positions,
	soloOutingCheckIns,
	soloOutings,
} from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

const MIN = 60_000
const HOUR = 3_600_000

async function seedPerson() {
	const { userId, ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	await db.insert(instanceManagers).values({ userId })
	return { userId, ctx, orgId: org.id, operationId: operation.id, assetId: asset.id }
}

async function addAsset(ctx: Context, organizationId: string, operationId: string) {
	const caller = createCaller(ctx)
	const statuses = await caller.assetStatus.list({ operationId })
	const status = statuses.find((s) => s.code === 'available')
	if (!status) throw new Error('available status not seeded')
	return caller.asset.create({
		name: 'Vélo 2',
		assetTypeId: await defaultAssetTypeId(ctx, operationId),
		organizationId,
		operationId,
		statusId: status.id,
	})
}

async function insertPositions(
	person: { userId: string; operationId: string },
	assetId: string,
	captures: { at: Date; lagMs?: number }[],
) {
	await db.insert(positions).values(
		captures.map(({ at, lagMs }) => ({
			id: crypto.randomUUID(),
			operationId: person.operationId,
			userId: person.userId,
			assetId,
			lat: 45.9,
			lon: 6.1,
			accuracy: 8,
			capturedAt: at,
			receivedAt: new Date(at.getTime() + (lagMs ?? 2_000)),
		})),
	)
}

function minutesFrom(start: number, count: number): { at: Date }[] {
	return Array.from({ length: count }, (_, i) => ({ at: new Date(start + i * MIN) }))
}

async function auditRows(actorUserId: string) {
	return db.select().from(instanceAuditLog).where(eq(instanceAuditLog.actorUserId, actorUserId))
}

describe('phoneReplay — access', () => {
	it('refuses both reads to an account that is not an Instance Manager', async () => {
		const { operationId, assetId, userId } = await seedPerson()
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const caller = createCaller(strangerCtx)
		const person = { operationId, assetId, userId }

		await expect(caller.phoneReplay.listTrackingSessions(person)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			caller.phoneReplay.getReplay({
				...person,
				from: new Date(Date.now() - HOUR),
				to: new Date(),
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('phoneReplay.listTrackingSessions', () => {
	it('lists the Tracking Sessions newest first, across an Asset change, without coordinates or audit', async () => {
		const person = await seedPerson()
		const secondAsset = await addAsset(person.ctx, person.orgId, person.operationId)
		const start = Date.now() - 10 * HOUR
		// Premier Suivi : 30 minutes sur le premier Moyen, puis 30 sur le second.
		await insertPositions(person, person.assetId, minutesFrom(start, 30))
		await insertPositions(person, secondAsset.id, minutesFrom(start + 30 * MIN, 30))
		// 3 heures de silence, puis un second Suivi de 20 minutes.
		await insertPositions(person, secondAsset.id, minutesFrom(start + 4 * HOUR, 20))

		const before = await auditRows(person.userId)
		const result = await createCaller(person.ctx).phoneReplay.listTrackingSessions({
			operationId: person.operationId,
			assetId: person.assetId,
			userId: person.userId,
		})

		expect(result.sessions.map((s) => s.pointCount)).toEqual([20, 60])
		expect(result.sessions[0]?.startedAt).toEqual(new Date(start + 4 * HOUR))
		expect(result.sessions[1]?.liveShare).toBe(1)
		expect(result.nextBefore).toBeNull()
		expect(JSON.stringify(result)).not.toMatch(/"lat"|"lon"/)
		expect(await auditRows(person.userId)).toHaveLength(before.length)
	})

	it('pages back with `before`, crossing the wire as an ISO string', async () => {
		const person = await seedPerson()
		const old = Date.now() - 40 * 24 * HOUR
		await insertPositions(person, person.assetId, minutesFrom(old, 5))
		await insertPositions(person, person.assetId, minutesFrom(Date.now() - HOUR, 5))
		const caller = createCaller(person.ctx)
		const scope = {
			operationId: person.operationId,
			assetId: person.assetId,
			userId: person.userId,
		}

		const first = await caller.phoneReplay.listTrackingSessions(scope)
		expect(first.sessions).toHaveLength(1)
		expect(first.nextBefore).toEqual(expect.any(String))

		const second = await caller.phoneReplay.listTrackingSessions({
			...scope,
			before: JSON.parse(JSON.stringify(first.nextBefore)),
		})
		expect(second.sessions).toHaveLength(1)
		expect(second.sessions[0]?.startedAt).toEqual(new Date(old))
		expect(second.nextBefore).toBeNull()
	})
})

describe('phoneReplay.getReplay', () => {
	it('serves every point, the Pauses and the solo outings, and writes one audit line', async () => {
		const person = await seedPerson()
		const start = Date.now() - 3 * HOUR
		await insertPositions(person, person.assetId, [
			...minutesFrom(start, 10),
			// 20 minutes en Pause, puis reprise
			...minutesFrom(start + 30 * MIN, 10),
		])
		await db.insert(logEntries).values(
			[
				{ code: 'unavailable', at: start + 10 * MIN },
				{ code: 'available', at: start + 29 * MIN },
			].map(({ code, at }) => ({
				id: crypto.randomUUID(),
				operationId: person.operationId,
				kind: 'system' as const,
				content: 'Statut changé',
				visibility: 'OPERATION' as const,
				targetType: 'asset' as const,
				targetId: person.assetId,
				code: 'ASSET_STATUS_CHANGED' as const,
				newStatusCode: code,
				createdAt: new Date(at),
			})),
		)
		const outingId = crypto.randomUUID()
		await db.insert(soloOutings).values({
			id: outingId,
			operationId: person.operationId,
			assetId: person.assetId,
			userId: person.userId,
			startedAt: new Date(start),
			plannedEndAt: new Date(start + HOUR),
			checkInIntervalMinutes: 30,
			graceMinutes: 5,
			signalLostMinutes: 15,
			nextCheckInDueAt: new Date(start + 30 * MIN),
		})
		await db.insert(soloOutingCheckIns).values({
			soloOutingId: outingId,
			clientId: 'c1',
			capturedAt: new Date(start + 5 * MIN),
		})

		const before = await auditRows(person.userId)
		// L'intervalle traverse le transport en chaînes ISO, comme depuis le navigateur.
		const input = JSON.parse(
			JSON.stringify({
				operationId: person.operationId,
				assetId: person.assetId,
				userId: person.userId,
				from: new Date(start - MIN),
				to: new Date(start + HOUR),
			}),
		)
		const replay = await createCaller(person.ctx).phoneReplay.getReplay(input)

		expect(replay.points).toHaveLength(20)
		expect(replay.sampleEvery).toBe(1)
		expect(replay.points[0]).toMatchObject({ lat: 45.9, lon: 6.1, lagSeconds: 2 })
		expect(replay.pauses).toEqual([
			{ start: new Date(start + 10 * MIN), end: new Date(start + 29 * MIN) },
		])
		expect(replay.episodes).toEqual([])
		expect(replay.summary?.silentSeconds).toBe(0)
		expect(replay.summary?.bands.map((b) => b.kind)).toEqual(['live', 'paused', 'live'])
		const got = replay.soloOutings.map((o) => [o.checkIns.length, o.graceMinutes, 'userId' in o])
		expect(got).toEqual([[1, 5, false]]) // The cadence, and nothing else of the row

		const after = await auditRows(person.userId)
		expect(after).toHaveLength(before.length + 1)
		const entry = after.find((row) => !before.some((b) => b.id === row.id))
		expect(entry?.action).toBe('tracker.replay.viewed')
		expect(entry?.metadata).toMatchObject({
			operationId: person.operationId,
			userId: person.userId,
			from: new Date(start - MIN).toISOString(),
			to: new Date(start + HOUR).toISOString(),
		})
	})

	it('serves nothing when the audit line cannot be written', async () => {
		const person = await seedPerson()
		await insertPositions(person, person.assetId, minutesFrom(Date.now() - 30 * MIN, 5))
		const auditModule = await import('../instance-audit')
		const spy = vi
			.spyOn(auditModule, 'logInstanceAuditEvent')
			.mockRejectedValueOnce(new Error('simulated audit-sink failure'))

		await expect(
			createCaller(person.ctx).phoneReplay.getReplay({
				operationId: person.operationId,
				assetId: person.assetId,
				userId: person.userId,
				from: new Date(Date.now() - HOUR),
				to: new Date(),
			}),
		).rejects.toThrow('simulated audit-sink failure')
		spy.mockRestore()
	})
})
