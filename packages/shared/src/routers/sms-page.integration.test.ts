import { alerts, db, eq, pool, smsRelayedRecords } from '@faufil/db'
import { buildSmsRecordsLink, encodeSmsRecord } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { callerWithRole, minutesAgo, setUpSmsOperation, smsLink } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

// The `/sms` page of the App Coordination.
const POSITION = { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 }

describe('sms.readLink', () => {
	it('finds the Operation, names the Moyen and the author, and records nothing', async () => {
		const { admin, operation, asset, userId } = await setUpSmsOperation()
		const at = minutesAgo(0)
		const link = smsLink(operation.id, [
			{ userId, assetId: asset.id, at, message: 'On sent la fumee' },
			{ userId, assetId: asset.id, at, position: POSITION, sosAttemptId: crypto.randomUUID() },
		])

		const page = await admin.sms.readLink({ link })
		expect(page).toMatchObject({
			ok: true,
			operation: { id: operation.id, name: operation.name, status: 'ACTIVE' },
		})
		if (!page.ok) throw new Error('refused')
		expect(page.records[0]).toMatchObject({
			index: 0,
			kind: 'message',
			asset: { id: asset.id, name: asset.name },
			at,
			message: 'On sent la fumee',
			received: null,
			blockedBy: null,
		})
		expect(page.records[1]).toMatchObject({ kind: 'sos', position: POSITION, alertId: null })
		expect(page.records[0]?.authorName).toEqual(expect.any(String))

		const opened = await db.select().from(alerts).where(eq(alerts.operationId, operation.id))
		expect(opened).toHaveLength(0)
	})

	it('says what a damaged link, or a link of an Operation the caller is not in, is', async () => {
		const { admin, operation, asset, userId } = await setUpSmsOperation()
		const link = smsLink(operation.id, [{ userId, assetId: asset.id, message: 'x' }])
		const damaged = `${link.slice(0, -3)}AAA`
		expect(await admin.sms.readLink({ link: damaged })).toEqual({ ok: false, reason: 'corrupt' })
		const stranger = createCaller((await signUpAndAuthenticate()).ctx)
		expect(await stranger.sms.readLink({ link })).toEqual({ ok: false, reason: 'noAccess' })
	})

	it('lets the other members read, with the reason they cannot confirm', async () => {
		const { operation, asset, userId, org, crew } = await setUpSmsOperation()
		const link = smsLink(operation.id, [{ userId, assetId: asset.id, position: POSITION }])
		const other = await createOrganizationAs((await signUpAndAuthenticate()).ctx)
		const editor = await callerWithRole(operation.id, org.id, 'EDITOR')
		const foreignEditor = await callerWithRole(operation.id, other.id, 'EDITOR')
		const blockOf = async (caller: typeof crew) => {
			const page = await caller.sms.readLink({ link })
			return page.ok ? page.records[0]?.blockedBy : 'refused'
		}
		expect(await blockOf(crew)).toBe('readOnly')
		expect(await blockOf(foreignEditor)).toBe('readOnly')
		expect(await blockOf(editor)).toBeNull()
	})

	it('refuses a record whose signature does not hold, and names nobody', async () => {
		const { admin, operation, asset, userId } = await setUpSmsOperation()
		const forged = encodeSmsRecord(
			{ userId, assetId: asset.id, at: minutesAgo(1), position: POSITION },
			operation.id,
			new Uint8Array(32),
		)
		const link = buildSmsRecordsLink(operation.id, [forged])
		const page = await admin.sms.readLink({ link })
		expect(page.ok && page.records[0]).toMatchObject({
			authorName: null,
			blockedBy: 'badSignature',
			position: POSITION,
		})
		const confirmed = await admin.sms.confirmRecord({
			operationId: operation.id,
			link,
			recordIndex: 0,
		})
		expect(confirmed).toMatchObject({ status: 'refused', reason: 'badSignature' })
	})

	it('says when the Operation is closed', async () => {
		const { admin, operation, asset, userId } = await setUpSmsOperation()
		const link = smsLink(operation.id, [{ userId, assetId: asset.id, message: 'x' }])
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		const page = await admin.sms.readLink({ link })
		expect(page.ok && page.records[0]?.blockedBy).toBe('operationClosed')
	})
})

describe('sms.confirmRecord', () => {
	it('opens the Alerte of a SOS once, with the confirming person as « via »', async () => {
		const { admin, adminId, operation, asset, userId } = await setUpSmsOperation()
		const link = smsLink(operation.id, [
			{
				userId,
				assetId: asset.id,
				at: minutesAgo(0),
				position: POSITION,
				sosAttemptId: crypto.randomUUID(),
			},
		])
		const input = { operationId: operation.id, link, recordIndex: 0 }

		const first = await admin.sms.confirmRecord(input)
		expect(first).toMatchObject({ index: 0, status: 'accepted', alertId: expect.any(String) })
		expect(await admin.sms.confirmRecord(input)).toMatchObject({
			status: 'known',
			alertId: first.alertId,
		})

		const page = await admin.sms.readLink({ link })
		expect(page.ok && page.records[0]).toMatchObject({
			alertId: first.alertId,
			received: { at: expect.any(Date), viaName: expect.any(String) },
		})
		const [row] = await db
			.select()
			.from(smsRelayedRecords)
			.where(eq(smsRelayedRecords.operationId, operation.id))
		expect(row).toMatchObject({ viaUserId: adminId, alertId: first.alertId })

		const receipts = await admin.sms.receipts({ operationId: operation.id })
		expect(receipts).toEqual([
			expect.objectContaining({
				assetId: asset.id,
				alertId: first.alertId,
				positionOutcome: 'current',
			}),
		])
	})

	it('is for an Admin, or an Éditeur who may edit this Moyen', async () => {
		const { operation, asset, userId, org, crew } = await setUpSmsOperation()
		const link = smsLink(operation.id, [
			{ userId, assetId: asset.id, at: minutesAgo(0), position: POSITION },
		])
		const input = { operationId: operation.id, link, recordIndex: 0 }
		await expect(crew.sms.confirmRecord(input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
		const editor = await callerWithRole(operation.id, org.id, 'EDITOR')
		expect(await editor.sms.confirmRecord(input)).toMatchObject({ status: 'accepted' })
		await expect(editor.sms.confirmRecord({ ...input, recordIndex: 3 })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})
	})

	it('keeps an older position in the history without moving the Moyen', async () => {
		const { admin, operation, asset, userId } = await setUpSmsOperation()
		await admin.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 45,
			lon: 6,
		})
		const link = smsLink(operation.id, [
			{ userId, assetId: asset.id, at: minutesAgo(0), position: POSITION },
		])
		// The record is a minute old at most; the map's position is from now.
		const page = await admin.sms.readLink({ link })
		expect(page.ok && page.records[0]?.newerOnMap).toEqual(expect.any(Date))
		expect(
			await admin.sms.confirmRecord({ operationId: operation.id, link, recordIndex: 0 }),
		).toMatchObject({ status: 'older' })
	})
})

describe('sms.receipts', () => {
	it('is for the members of the Operation', async () => {
		const { operation } = await setUpSmsOperation()
		const stranger = createCaller((await signUpAndAuthenticate()).ctx)
		await expect(stranger.sms.receipts({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})
