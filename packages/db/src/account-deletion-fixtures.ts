// The account-deletion integration tests' shared setup, driven through Better
// Auth exactly as the tRPC mutation does. Used by `account-deletion.integration.test.ts`
// and `account-deletion-temporary-assets.integration.test.ts`.
import { generateId } from '@faufil/domain'

import { auth } from './auth'
import { db } from './db'
import {
	assetStatusDefinitions,
	assetTypes,
	assets,
	authMembers,
	operations,
	organizations,
} from './schema'

export const PASSWORD = 'correct-horse-battery-staple'

export async function createUser(name = 'Deletion User') {
	const email = `delete-account-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({ body: { email, password: PASSWORD, name } })
	return { userId: signUp.user.id, email }
}

// A real request's worth of headers: `auth.api.deleteUser` resolves the session from
// them, which is exactly why the mutation takes no `userId` and can only ever delete
// its own caller.
export async function headersFor(email: string): Promise<Headers> {
	const response = await auth.api.signInEmail({
		body: { email, password: PASSWORD },
		asResponse: true,
	})
	const token = response.headers.get('set-auth-token')
	if (!token) throw new Error('no set-auth-token header on sign-in')
	return new Headers({ Authorization: `Bearer ${token}` })
}

export async function deleteAccount(email: string) {
	return auth.api.deleteUser({ headers: await headersFor(email), body: {} })
}

export async function createOrganizationFor(userId: string, name = 'Deletion Org') {
	const authOrg = await auth.api.createOrganization({
		body: { name, slug: crypto.randomUUID(), userId },
	})
	if (!authOrg) throw new Error('createOrganization returned null')
	const organizationId = generateId()
	await db.insert(organizations).values({
		id: organizationId,
		betterAuthOrganizationId: authOrg.id,
		name,
		tag: `DA-${crypto.randomUUID()}`,
	})
	return { organizationId, betterAuthOrganizationId: authOrg.id }
}

export async function addMember(betterAuthOrganizationId: string, userId: string, role: string) {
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

export async function createOperationWithAsset(organizationId: string) {
	const operationId = generateId()
	await db.insert(operations).values({
		id: operationId,
		name: 'Deletion Op',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const statusId = generateId()
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'Disponible', color: '#00ff00' })
	const assetTypeId = generateId()
	await db
		.insert(assetTypes)
		.values({ id: assetTypeId, operationId, name: 'Véhicule', profile: 'vehicle', icon: 'Car' })
	const assetId = generateId()
	await db
		.insert(assets)
		.values({ id: assetId, operationId, organizationId, name: 'VL 1', assetTypeId, statusId })
	return { operationId, assetId }
}
