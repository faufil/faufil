import {
	assetTypeTemplates,
	auth,
	authMembers,
	db,
	eq,
	poiTypeTemplates,
	pool,
	zoneTypeTemplates,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { appRouter } from '../router'
import { createCallerFactory } from '../trpc'
import type { Context } from '../trpc-context'
import { provisionOrganization } from './organization'

const createCaller = createCallerFactory(appRouter)
const anonymous: Context = { session: null }

afterEach(() => {
	vi.unstubAllEnvs()
})

afterAll(async () => {
	await pool.end()
})

async function createUser(): Promise<string> {
	const result = await auth.api.signUpEmail({
		body: {
			email: `setup-test-${crypto.randomUUID()}@example.test`,
			password: 'correct-horse-battery-staple',
			name: 'Setup Test User',
		},
	})
	return result.user.id
}

describe('provisionOrganization (extracted org-creation core)', () => {
	it('creates a FREE Org, seeds the three default template sets, and makes the owner ADMIN', async () => {
		const ownerUserId = await createUser()
		const org = await provisionOrganization({
			ownerUserId,
			name: 'Provision Test Org',
			tag: `PT-${crypto.randomUUID()}`,
		})

		expect(org.tier).toBe('FREE')
		expect(org.name).toBe('Provision Test Org')

		const assetTemplates = await db
			.select()
			.from(assetTypeTemplates)
			.where(eq(assetTypeTemplates.organizationId, org.id))
		const poiTemplates = await db
			.select()
			.from(poiTypeTemplates)
			.where(eq(poiTypeTemplates.organizationId, org.id))
		const zoneTemplates = await db
			.select()
			.from(zoneTypeTemplates)
			.where(eq(zoneTypeTemplates.organizationId, org.id))
		expect(assetTemplates).toHaveLength(5)
		expect(poiTemplates).toHaveLength(4)
		expect(zoneTemplates).toHaveLength(3)

		const [membership] = await db
			.select()
			.from(authMembers)
			.where(eq(authMembers.userId, ownerUserId))
		expect(membership?.organizationRole).toBe('ADMIN')
	})

	it('honours an explicit PAID tier (the cloud-provisioning path)', async () => {
		const ownerUserId = await createUser()
		const org = await provisionOrganization({
			ownerUserId,
			name: 'Paid Org',
			tag: `PD-${crypto.randomUUID()}`,
			tier: 'PAID',
		})
		expect(org.tier).toBe('PAID')
	})
})

describe('setup router', () => {
	const caller = createCaller(anonymous)

	const firstAdminInput = () => ({
		name: 'First Admin',
		email: `first-admin-${crypto.randomUUID()}@example.test`,
		password: 'correct-horse-battery-staple',
		organizationName: 'First Org',
		organizationTag: `FO-${crypto.randomUUID()}`,
		setupToken: 'not-checked-on-a-locked-instance',
	})

	it('status.available is false on a self-hosted instance that already has accounts', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', undefined) // default self-hosted
		await createUser() // guarantee the users table is non-empty
		const status = await caller.setup.status()
		expect(status.available).toBe(false)
	})

	it('status.available is false in cloud mode regardless of the users table', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', 'cloud')
		const status = await caller.setup.status()
		expect(status.available).toBe(false)
	})

	it('createFirstAdmin is FORBIDDEN in cloud mode (invite-only)', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', 'cloud')
		await expect(caller.setup.createFirstAdmin(firstAdminInput())).rejects.toThrowError(
			/not available/i,
		)
	})

	it('createFirstAdmin is FORBIDDEN on a self-hosted instance that is already initialised', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', undefined) // default self-hosted
		await createUser() // an account already exists ⇒ wizard is locked
		await expect(caller.setup.createFirstAdmin(firstAdminInput())).rejects.toThrowError(
			/not available/i,
		)
	})

	// status.deploymentMode is what apps/command reads to hide "Créer une
	// organisation" on cloud.
	it('status.deploymentMode is self-hosted by default', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', undefined)
		const status = await caller.setup.status()
		expect(status.deploymentMode).toBe('self-hosted')
	})

	it('status.deploymentMode is cloud when the env flag is set', async () => {
		vi.stubEnv('FAUFIL_DEPLOYMENT_MODE', 'cloud')
		const status = await caller.setup.status()
		expect(status.deploymentMode).toBe('cloud')
	})
})
