import { db, operationMembers } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './router-harness'

// Admin (creator), an Éditeur and a Membre of the same Organization/Team/Asset,
// ready to send/receive against — the shared shape the message tests build on.
export async function setUpMessagingFixture() {
	const { userId: adminUserId, ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const operation = await createCaller(adminCtx).operation.create({
		name: 'Messaging Test Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const team = await createCaller(adminCtx).team.create({
		name: 'Alpha',
		operationId: operation.id,
		organizationId: org.id,
	})
	const statuses = await createCaller(adminCtx).assetStatus.list({ operationId: operation.id })
	const activeStatus = statuses.find((s) => s.code === 'active')
	if (!activeStatus) throw new Error('active status not seeded')
	const asset = await createCaller(adminCtx).asset.create({
		name: 'Ambulance',
		assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
		organizationId: org.id,
		operationId: operation.id,
		teamId: team.id,
		statusId: activeStatus.id,
	})

	const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: memberUserId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await createCaller(adminCtx).assignment.assign({
		operationId: operation.id,
		userId: memberUserId,
		assetId: asset.id,
	})

	const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: editorUserId,
		organizationId: org.id,
		role: 'EDITOR',
	})

	return {
		adminUserId,
		adminCtx,
		org,
		operation,
		team,
		asset,
		memberUserId,
		memberCtx,
		editorUserId,
		editorCtx,
	}
}
