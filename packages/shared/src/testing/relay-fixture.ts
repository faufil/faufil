// Three crew members (A, B, C), each on a Moyen of their own, for the records that travel
// from phone to phone by SMS or beacon before a phone with internet deposits them.
import { assignments, db, eq } from '@faufil/db'
import { type SmsRecordInput, base64UrlEncode, encodeSmsRecord } from '@faufil/domain'

import { smsRecordKey } from '../sms-record-key'
import { createCaller, signUpAndAuthenticate } from './router-harness'
import { addOperationMember, minutesAgo, setUpSmsOperation } from './sms-fixture'

// Three crew members, each on a Moyen of their own; A's Moyen is in an Équipe. Records are
// signed as the App Terrain does, with the key its owner gets in her mission context.
type Caller = ReturnType<typeof createCaller>
type SmsOperation = Awaited<ReturnType<typeof setUpSmsOperation>>
interface Crew {
	userId: string
	asset: SmsOperation['asset']
	caller: Caller
}

export async function setUpRelay(): Promise<
	SmsOperation & { team: { id: string }; a: Crew; b: Crew; c: Crew }
> {
	const base = await setUpSmsOperation()
	const { admin, operation, org } = base
	const team = await admin.team.create({
		name: 'Nord',
		operationId: operation.id,
		organizationId: org.id,
	})
	await admin.asset.update({ id: base.asset.id, teamId: team.id })
	const statusId = base.asset.statusId

	const addCrew = async (assetName: string): Promise<Crew> => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const asset = await admin.asset.create({
			name: assetName,
			assetTypeId: base.asset.assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId,
		})
		await addOperationMember(operation.id, userId, org.id, 'MEMBER')
		await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { userId, asset, caller: createCaller(ctx) }
	}
	const b = await addCrew('VPS 2')
	const c = await addCrew('VPS 3')
	// The records are dated a few minutes back: everyone was already on their Moyen then.
	await db
		.update(assignments)
		.set({ startedAt: new Date(Date.now() - 3_600_000) })
		.where(eq(assignments.operationId, operation.id))
	return {
		...base,
		team,
		a: { userId: base.userId, asset: base.asset, caller: base.crew },
		b,
		c,
	}
}

export type RecordFields = Partial<SmsRecordInput> & Pick<SmsRecordInput, 'userId' | 'assetId'>

/** A record signed by `signerId` (its author by default), base64url as the phone deposits it. */
export function signedRecord(operationId: string, fields: RecordFields, signerId = fields.userId) {
	const bytes = encodeSmsRecord(
		{ at: minutesAgo(2), ...fields },
		operationId,
		smsRecordKey(operationId, signerId),
	)
	return base64UrlEncode(bytes)
}
