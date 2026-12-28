import { db, operationMembers } from '@faufil/db'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './router-harness'

type Caller = ReturnType<typeof createCaller>
type CreatedOperation = Awaited<ReturnType<typeof createOperationWithAssetAs>>

export interface SoloOutingSetUp {
	admin: Caller
	operation: CreatedOperation['operation']
	asset: CreatedOperation['asset']
	userId: string
	crew: Caller
}

// An active Operation with the Sortie en solo allowed (unless
// `enabled` is false), and a crew member holding its Moyen.
export async function setUpSoloOuting({
	enabled = true,
}: { enabled?: boolean } = {}): Promise<SoloOutingSetUp> {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({
		id: operation.id,
		status: 'ACTIVE',
		soloOutingEnabled: enabled,
	})

	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	return { admin, operation, asset, userId, crew: createCaller(ctx) }
}

// The crew member starts their own Sortie.
export async function startOuting(s: SoloOutingSetUp, plannedDurationMinutes = 240) {
	return s.crew.soloOuting.start({ operationId: s.operation.id, plannedDurationMinutes })
}
