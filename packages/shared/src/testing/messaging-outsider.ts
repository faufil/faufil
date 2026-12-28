import { db, operationMembers } from '@faufil/db'

import type { setUpMessagingFixture } from './messaging-fixture'
import { createCaller, defaultAssetTypeId, signUpAndAuthenticate } from './router-harness'

// A Membre crewing another Moyen of another Équipe: they cannot read Ambulance's fil.
export async function addOutsider(fixture: Awaited<ReturnType<typeof setUpMessagingFixture>>) {
	const { adminCtx, operation, org } = fixture
	const bravo = await createCaller(adminCtx).team.create({
		name: 'Bravo',
		operationId: operation.id,
		organizationId: org.id,
	})
	const statuses = await createCaller(adminCtx).assetStatus.list({ operationId: operation.id })
	const otherAsset = await createCaller(adminCtx).asset.create({
		name: 'VSAV',
		assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
		organizationId: org.id,
		operationId: operation.id,
		teamId: bravo.id,
		statusId: statuses[0]?.id as string,
	})
	const { userId: outsiderId, ctx: outsiderCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: outsiderId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await createCaller(adminCtx).assignment.assign({
		operationId: operation.id,
		userId: outsiderId,
		assetId: otherAsset.id,
	})
	return outsiderCtx
}
