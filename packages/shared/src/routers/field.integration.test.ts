import { and, db, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('field.missionContext', () => {
	async function setUpAssignedMember() {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})
		return { ctx, operation, asset, userCtx }
	}

	it("returns the caller's Asset Status and a null destination when no POI is assigned", async () => {
		const { operation, userCtx } = await setUpAssignedMember()
		const result = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
		// The Asset carries the uncustomized 'active' default, so its
		// label is null ("not customized"); the client resolves it per locale via the
		// stable `code`. A customized org template would surface a verbatim label here.
		expect(result.assetStatus).toEqual({ label: null, code: 'active' })
		expect(result.destination).toBeNull()
		// The notification's identity line: which Operation this device is
		// transmitting on. Carried here so the headless/offline path reads it from the
		// persisted context rather than losing it with the network.
		expect(result.operationName).toBe(operation.name)
	})

	it('returns the Operation name even for a caller holding no active Assignment', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const result = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
		// The early return for "no Assignment" must not drop the name — the notification
		// still says which Operation is being tracked.
		expect(result.assetStatus).toBeNull()
		expect(result.operationName).toBe(operation.name)
	})

	it('returns the destination name, coordinates and initial reference distance when a POI is assigned', async () => {
		const { ctx, operation, asset, userCtx } = await setUpAssignedMember()
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Cap Vert',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		// ~111km north of the POI (1° latitude) — same round reference fixture as the
		// initialDistanceMeters tests, so the captured distance is easy to assert.
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 47.85,
			lon: 2.35,
		})
		await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const result = await waitFor(async () => {
			const r = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
			return r.destination?.initialDistanceMeters != null ? r : undefined
		})
		expect(result.destination?.poiName).toBe('Cap Vert')
		expect(result.destination?.lat).toBe(48.85)
		expect(result.destination?.lon).toBe(2.35)
		expect(result.destination?.initialDistanceMeters).toBeGreaterThan(110_000)
		expect(result.destination?.initialDistanceMeters).toBeLessThan(112_000)
		// Status is still surfaced alongside the destination — now the 'en_route'
		// code, since dispatch moves the Asset there; it only becomes
		// 'active' on arrival, and this fixture sits 111km away. The
		// label is null (uncustomized default), resolved per locale via the code.
		expect(result.assetStatus?.code).toBe('en_route')
		expect(result.assetStatus?.label).toBeNull()
	})

	it('returns null status and destination when the caller holds no active Assignment', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const result = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
		expect(result.assetStatus).toBeNull()
		expect(result.destination).toBeNull()
	})

	// The App Lock policy rides in this
	// same payload the device already polls at startup/heartbeat, never a
	// dedicated call, so the phone learns a policy change without an extra
	// request or screen.
	it("carries the caller's Organization app lock policy, and null when disabled (the default)", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const disabled = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
		expect(disabled.appLockDelaySeconds).toBeNull()

		await createCaller(adminCtx).organization.updateAppLockPolicy({
			id: org.id,
			appLockDelaySeconds: 45,
		})

		const enabled = await createCaller(userCtx).field.missionContext({ operationId: operation.id })
		expect(enabled.appLockDelaySeconds).toBe(45)
	})

	// The read-scoping floor: a caller with no `operationMembers` row at
	// all used to still learn the Operation's name (and, in principle, its
	// Organization's app-lock policy) by merely guessing an operationId.
	it('rejects a caller with no membership on the Operation at all', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).field.missionContext({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('field.reportDeviceEvent', () => {
	async function setUpAssignedMember() {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { ctx, caller, operation, asset }
	}

	it('writes a Journal entry carrying the telemetry, targeted at the reporting Moyen', async () => {
		const { caller, operation, asset } = await setUpAssignedMember()

		await caller.field.reportDeviceEvent({
			operationId: operation.id,
			code: 'FIELD_DEVICE_HEARTBEAT',
			location: { lat: 45.76258, lon: 4.84369, accuracy: 15, batteryLevel: 82 },
		})

		const entries = await caller.logEntry.list({ operationId: operation.id })
		const entry = entries.find((row) => row.code === 'FIELD_DEVICE_HEARTBEAT')
		expect(entry?.content).toContain('45.76258, 4.84369')
		expect(entry?.content).toContain('±15 m')
		expect(entry?.content).toContain('bat. 82%')
		// The entry points at the Moyen rather than its driver: that is what makes the
		// Journal line readable next to every other Asset-targeted event.
		expect(entry?.targetType).toBe('asset')
		expect(entry?.targetId).toBe(asset.id)
	})

	// The level column exists so an operator can filter; a routine tick and a
	// connectivity gap must not land on the same rung.
	it('levels a heartbeat Low and a connectivity change Minor', async () => {
		const { caller, operation } = await setUpAssignedMember()

		await caller.field.reportDeviceEvent({
			operationId: operation.id,
			code: 'FIELD_DEVICE_HEARTBEAT',
		})
		await caller.field.reportDeviceEvent({
			operationId: operation.id,
			code: 'FIELD_CONNECTIVITY_LOST',
		})

		const entries = await caller.logEntry.list({ operationId: operation.id })
		expect(entries.find((row) => row.code === 'FIELD_DEVICE_HEARTBEAT')?.level).toBe('1')
		expect(entries.find((row) => row.code === 'FIELD_CONNECTIVITY_LOST')?.level).toBe('2')
	})

	// The hole the first pass left open: `protectedProcedure` proves "logged in", and the
	// `operationId` comes from the client. Without an Assignment check, any account could
	// write into any Operation's immutable Journal by guessing a uuid.
	it('writes nothing for a caller holding no active Assignment in the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		await createCaller(outsiderCtx).field.reportDeviceEvent({
			operationId: operation.id,
			code: 'FIELD_DEVICE_HEARTBEAT',
		})

		const entries = await createCaller(ctx).logEntry.list({ operationId: operation.id })
		expect(entries.filter((row) => row.code === 'FIELD_DEVICE_HEARTBEAT')).toHaveLength(0)
	})

	// A paused Moyen leaves no trace, and these entries carry
	// coordinates in their text. Same resolver as `position.report`, so the two cannot
	// disagree about what Pause means.
	it('drops the event silently while the Moyen is paused (unavailable)', async () => {
		const { caller, operation } = await setUpAssignedMember()
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await caller.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

		await caller.field.reportDeviceEvent({
			operationId: operation.id,
			code: 'FIELD_DEVICE_HEARTBEAT',
			location: { lat: 45.76258, lon: 4.84369 },
		})

		const entries = await caller.logEntry.list({ operationId: operation.id })
		expect(entries.filter((row) => row.code === 'FIELD_DEVICE_HEARTBEAT')).toHaveLength(0)
	})
})
