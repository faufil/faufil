// An ACTIVE Operation with one crew member on one Moyen, and the SMS links that crew
// member's App Terrain would prepare, signed with the key the server gives each person.
import { db, operationMembers } from '@faufil/db'
import { type SmsRecordInput, buildSmsRecordsLink, encodeSmsRecord } from '@faufil/domain'

import { smsRecordKey } from '../sms-record-key'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './router-harness'

type Caller = ReturnType<typeof createCaller>
type Created = Awaited<ReturnType<typeof createOperationWithAssetAs>>

export async function setUpSmsOperation(): Promise<{
	admin: Caller
	adminId: string
	operation: Created['operation']
	asset: Created['asset']
	org: Awaited<ReturnType<typeof createOrganizationAs>>
	userId: string
	crew: Caller
}> {
	const { ctx: adminCtx, userId: adminId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	const { userId, ctx } = await signUpAndAuthenticate()
	await addOperationMember(operation.id, userId, org.id, 'MEMBER')
	await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	return { admin, adminId, operation, asset, org, userId, crew: createCaller(ctx) }
}

export async function addOperationMember(
	operationId: string,
	userId: string,
	organizationId: string,
	role: 'ADMIN' | 'EDITOR' | 'MEMBER' | 'OBSERVER',
) {
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId,
		organizationId,
		role,
	})
}

/** A signed-in caller with `role` in the Operation, for another Organization when given. */
export async function callerWithRole(
	operationId: string,
	organizationId: string,
	role: 'ADMIN' | 'EDITOR' | 'MEMBER' | 'OBSERVER',
): Promise<Caller> {
	const { userId, ctx } = await signUpAndAuthenticate()
	await addOperationMember(operationId, userId, organizationId, role)
	return createCaller(ctx)
}

/** Whole minutes: the link keeps no seconds. */
export function minutesAgo(minutes: number): Date {
	return new Date(Math.floor(Date.now() / 60_000) * 60_000 - minutes * 60_000)
}

export function smsLink(
	operationId: string,
	records: Array<Partial<SmsRecordInput> & Pick<SmsRecordInput, 'userId' | 'assetId'>>,
): string {
	return buildSmsRecordsLink(
		operationId,
		records.map((record) =>
			encodeSmsRecord(
				{ at: minutesAgo(2), ...record },
				operationId,
				smsRecordKey(operationId, record.userId),
			),
		),
	)
}

export { pauseMoyen } from './pause-fixture'
