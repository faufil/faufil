// A person's number, its sharing, the Operation's « SMS entre
// équipiers » setting, and the roster that alone gives the number to teammates.
import {
	and,
	db,
	eq,
	logEntries,
	operationMembers,
	operationOrganizations,
	pool,
	userPhoneNumbers,
	users,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { setUpSmsOperation } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

const NUMBER = '+33612345678'
const OTHER = '+33698765432'

describe('account.phoneNumber', () => {
	it('is empty by default, then saved, shared and removed by the person', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const me = createCaller(ctx)
		expect(await me.account.phoneNumber()).toEqual({ phoneNumber: null, shared: false })

		expect(await me.account.updatePhoneNumber({ phoneNumber: NUMBER })).toEqual({
			phoneNumber: NUMBER,
			shared: false,
		})
		expect(await me.account.updatePhoneNumber({ shared: true })).toEqual({
			phoneNumber: NUMBER,
			shared: true,
		})
		expect(await me.account.updatePhoneNumber({ phoneNumber: OTHER })).toEqual({
			phoneNumber: OTHER,
			shared: true,
		})
		expect(await me.account.phoneNumber()).toEqual({ phoneNumber: OTHER, shared: true })
	})

	it('removing the number ends the sharing', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const me = createCaller(ctx)
		await me.account.updatePhoneNumber({ phoneNumber: NUMBER, shared: true })

		expect(await me.account.updatePhoneNumber({ phoneNumber: null })).toEqual({
			phoneNumber: null,
			shared: false,
		})
		const rows = await db.select().from(userPhoneNumbers).where(eq(userPhoneNumbers.userId, userId))
		expect(rows).toEqual([])
		await me.account.updatePhoneNumber({ phoneNumber: NUMBER })
		expect(await me.account.phoneNumber()).toEqual({ phoneNumber: NUMBER, shared: false })
	})

	it('refuses a number not in E.164 form, and sharing without a number', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const me = createCaller(ctx)
		for (const phoneNumber of ['06 12 34 56 78', '0612345678', '+999123']) {
			await expect(me.account.updatePhoneNumber({ phoneNumber })).rejects.toMatchObject({
				code: 'BAD_REQUEST',
			})
		}
		await expect(me.account.updatePhoneNumber({ shared: true })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
		expect(await me.account.phoneNumber()).toEqual({ phoneNumber: null, shared: false })
	})

	it("changes the caller's own number only", async () => {
		const { ctx: aliceCtx } = await signUpAndAuthenticate()
		const { ctx: bobCtx } = await signUpAndAuthenticate()
		await createCaller(aliceCtx).account.updatePhoneNumber({ phoneNumber: NUMBER, shared: true })
		expect(await createCaller(bobCtx).account.phoneNumber()).toEqual({
			phoneNumber: null,
			shared: false,
		})
	})

	it('is deleted with the account', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		await createCaller(ctx).account.updatePhoneNumber({ phoneNumber: NUMBER, shared: true })
		await db.delete(users).where(eq(users.id, userId))
		const rows = await db.select().from(userPhoneNumbers).where(eq(userPhoneNumbers.userId, userId))
		expect(rows).toEqual([])
	})
})

describe('« SMS entre équipiers »', () => {
	it('is off by default, changed by an Admin, journaled, and read by the App Terrain', async () => {
		const { admin, crew, operation } = await setUpSmsOperation()
		expect(await admin.sms.teamSettings({ operationId: operation.id })).toMatchObject({
			teammatesEnabled: false,
		})
		const context = () => crew.field.missionContext({ operationId: operation.id })
		expect((await context()).teammateSms).toBe(false)

		await expect(
			crew.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const saved = await admin.sms.updateTeamSettings({
			operationId: operation.id,
			teammatesEnabled: true,
		})
		expect(saved).toMatchObject({ teammatesEnabled: true, enabled: false, number: null })
		expect((await context()).teammateSms).toBe(true)

		const entry = await waitFor(async () => {
			const [row] = await db
				.select()
				.from(logEntries)
				.where(
					and(
						eq(logEntries.operationId, operation.id),
						eq(logEntries.code, 'OPERATION_SETTINGS_CHANGED'),
					),
				)
			return row
		})
		expect(entry.content).toBe('SMS entre équipiers : activés.')
	})
})

/**
 * An ACTIVE Operation of one Organization, a crew member who shares her number, and a
 * teammate of the same Organization who reads the roster.
 */
async function setUpTeammates() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const admin = createCaller(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	const member = async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { userId, ctx, caller: createCaller(ctx) }
	}
	const crew = await member()
	const reader = await member()
	await crew.caller.account.updatePhoneNumber({ phoneNumber: NUMBER, shared: true })
	const numberSeen = async () => {
		const roster = await reader.caller.assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		return roster.find((row) => row.userId === crew.userId)?.phoneNumber
	}
	return {
		admin,
		adminCtx,
		operation,
		asset,
		crew: crew.caller,
		userId: crew.userId,
		reader: reader.caller,
		readerCtx: reader.ctx,
		readerId: reader.userId,
		numberSeen,
	}
}

describe('assignment.listMyOrganizationRoster phoneNumber', () => {
	it('gives a shared number only once the Operation has « SMS entre équipiers » on', async () => {
		const { admin, operation, numberSeen } = await setUpTeammates()
		expect(await numberSeen()).toBeNull()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		expect(await numberSeen()).toBe(NUMBER)
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: false })
		expect(await numberSeen()).toBeNull()
	})

	it('never gives a number that is not shared', async () => {
		const { admin, crew, operation, numberSeen } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		await crew.account.updatePhoneNumber({ shared: false })
		expect(await numberSeen()).toBeNull()
		await crew.account.updatePhoneNumber({ shared: true })
		expect(await numberSeen()).toBe(NUMBER)
		await crew.account.updatePhoneNumber({ phoneNumber: null })
		expect(await numberSeen()).toBeNull()
	})

	it('stops at the next call when the Affectation ends', async () => {
		const { admin, operation, userId, numberSeen } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		expect(await numberSeen()).toBe(NUMBER)
		await admin.assignment.unassign({ operationId: operation.id, userId })
		expect(await numberSeen()).toBeUndefined()
	})

	it("stops at the next call when the reader's own Affectation ends", async () => {
		const { admin, operation, readerId, reader } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		await admin.assignment.unassign({ operationId: operation.id, userId: readerId })
		expect(await reader.assignment.listMyOrganizationRoster({ operationId: operation.id })).toEqual(
			[],
		)
	})

	it('stops at the next call when the Operation is closed', async () => {
		const { admin, operation, numberSeen } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		expect(await numberSeen()).toBe(NUMBER)
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(await numberSeen()).toBeNull()
	})

	it('is never given to an Agent, the MCP server or an Application', async () => {
		const { admin, operation, readerCtx, userId } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		const contexts = [
			{ ...readerCtx, agent: { recordRefusal: async () => {} } },
			{ ...readerCtx, origin: 'mcp' as const },
			{ ...readerCtx, application: { clientId: 'test-app' } },
		]
		for (const ctx of contexts) {
			const roster = await createCaller(ctx).assignment.listMyOrganizationRoster({
				operationId: operation.id,
			})
			expect(roster.find((row) => row.userId === userId)?.phoneNumber).toBeNull()
		}
	})

	it('stays within the Organization when two share an Operation', async () => {
		const { admin, adminCtx, operation, asset, reader, numberSeen } = await setUpTeammates()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })

		// A second Organization in the same Operation, with its own Moyen and crew member.
		const otherOrg = await createOrganizationAs(adminCtx)
		// A Moyen's Organization must take part in the Operation.
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: otherOrg.id,
		})
		const otherAsset = await admin.asset.create({
			name: 'Autre Organisation',
			assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const { userId: outsiderId, ctx: outsiderCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: outsiderId,
			organizationId: otherOrg.id,
			role: 'MEMBER',
		})
		await admin.assignment.assign({
			operationId: operation.id,
			userId: outsiderId,
			assetId: otherAsset.id,
		})
		const outsider = createCaller(outsiderCtx)
		await outsider.account.updatePhoneNumber({ phoneNumber: OTHER, shared: true })

		// Each side reads only its own Organization's numbers.
		expect(await numberSeen()).toBe(NUMBER)
		const ourRoster = await reader.assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		expect(ourRoster.map((row) => row.userId)).not.toContain(outsiderId)
		expect(JSON.stringify(ourRoster)).not.toContain(OTHER)
		const theirs = await outsider.assignment.listMyOrganizationRoster({ operationId: operation.id })
		expect(theirs.map((row) => row.userId)).toEqual([outsiderId])
		expect(theirs[0]?.phoneNumber).toBe(OTHER)
		// The Coordination's own list of Affectations never carries a number.
		const all = await admin.assignment.listActive({ operationId: operation.id })
		expect(JSON.stringify(all)).not.toContain(OTHER)
		expect(JSON.stringify(all)).not.toContain(NUMBER)
	})
})
