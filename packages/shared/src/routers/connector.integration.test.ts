import { connectors, db, eq, organizationAuditLog, pool, sql } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { findConnectorByKey, hashConnectorKey } from '../connector-key'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

// Connectors: create, enable, replace the key, delete.

afterAll(async () => {
	await pool.end()
})

async function setUp() {
	const admin = await signUpAndAuthenticate()
	const org = await createOrganizationAs(admin.ctx)
	const editor = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, editor.userId, 'EDITOR')
	const created = await createCaller(admin.ctx).connector.create({
		organizationId: org.id,
		type: 'generic',
		name: 'Traccar du dépôt',
	})
	if (created.key === null) throw new Error('a generic Connector has a key')
	return { admin, editor, org, created: { ...created, key: created.key } }
}

async function auditOf(organizationId: string) {
	return db
		.select()
		.from(organizationAuditLog)
		.where(eq(organizationAuditLog.organizationId, organizationId))
}

describe('connector permissions', () => {
	it('lets an Éditeur list but neither create nor replace a key', async () => {
		const { editor, org, created } = await setUp()
		const caller = createCaller(editor.ctx)

		expect(await caller.connector.list({ organizationId: org.id })).toHaveLength(1)
		await expect(
			caller.connector.create({ organizationId: org.id, type: 'generic', name: 'X' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			caller.connector.regenerateKey({ id: created.connector.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			caller.connector.setEnabled({ id: created.connector.id, enabled: false }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(caller.connector.delete({ id: created.connector.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('refuses a member of another Organization', async () => {
		const { created } = await setUp()
		const outsider = await signUpAndAuthenticate()
		await expect(
			createCaller(outsider.ctx).connector.rename({ id: created.connector.id, name: 'Pris' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('refuses a plain member the list', async () => {
		const { org } = await setUp()
		const member = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, member.userId, 'MEMBER')
		await expect(
			createCaller(member.ctx).connector.list({ organizationId: org.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('connector key', () => {
	it('is shown once, prefixed, and never stored or listed in clear', async () => {
		const { admin, org, created } = await setUp()
		expect(created.key).toMatch(/^fck_[A-Za-z0-9_-]{43}$/)

		const listed = await createCaller(admin.ctx).connector.list({ organizationId: org.id })
		expect(JSON.stringify(listed)).not.toContain(created.key)

		const [row] = await db.select().from(connectors).where(eq(connectors.id, created.connector.id))
		expect(row?.keyHash).toBe(hashConnectorKey(created.key))
		const { rows } = await db.execute<{ found: number }>(
			sql`SELECT count(*)::int AS found FROM connectors WHERE row_to_json(connectors)::text LIKE ${`%${created.key}%`}`,
		)
		expect(rows[0]?.found).toBe(0)
	})

	it('refuses the old key from the next call once replaced', async () => {
		const { admin, created } = await setUp()
		expect((await findConnectorByKey(created.key))?.id).toBe(created.connector.id)

		const replaced = await createCaller(admin.ctx).connector.regenerateKey({
			id: created.connector.id,
		})

		expect(replaced.key).not.toBe(created.key)
		expect(await findConnectorByKey(created.key)).toBeNull()
		expect((await findConnectorByKey(replaced.key))?.id).toBe(created.connector.id)
	})

	it('resolves a disabled Connector as disabled', async () => {
		const { admin, created } = await setUp()
		const caller = createCaller(admin.ctx)

		const disabled = await caller.connector.setEnabled({ id: created.connector.id, enabled: false })
		expect(disabled.enabled).toBe(false)
		expect(await findConnectorByKey(created.key)).toMatchObject({ enabled: false })

		await caller.connector.setEnabled({ id: created.connector.id, enabled: true })
		expect(await findConnectorByKey(created.key)).toMatchObject({ enabled: true })
	})
})

describe('connector register', () => {
	it('writes creation, disable, enable, new key and deletion, never the key', async () => {
		const { admin, org, created } = await setUp()
		const caller = createCaller(admin.ctx)
		await caller.connector.rename({ id: created.connector.id, name: 'Traccar' })
		await caller.connector.setEnabled({ id: created.connector.id, enabled: false })
		await caller.connector.setEnabled({ id: created.connector.id, enabled: false })
		await caller.connector.setEnabled({ id: created.connector.id, enabled: true })
		const replaced = await caller.connector.regenerateKey({ id: created.connector.id })
		await caller.connector.delete({ id: created.connector.id })

		const entries = (await auditOf(org.id)).filter((e) => e.action.startsWith('CONNECTOR_'))
		expect(entries.map((e) => e.action).sort()).toEqual(
			[
				'CONNECTOR_CREATED',
				'CONNECTOR_DELETED',
				'CONNECTOR_DISABLED',
				'CONNECTOR_ENABLED',
				'CONNECTOR_KEY_REGENERATED',
			].sort(),
		)
		const text = JSON.stringify(entries)
		expect(text).not.toContain(created.key)
		expect(text).not.toContain(replaced.key)
		expect(await caller.connector.list({ organizationId: org.id })).toHaveLength(0)
	})
})

describe('connector deletion', () => {
	it('is refused while a device is enrolled, with the count', async () => {
		const { admin, org, created } = await setUp()
		const caller = createCaller(admin.ctx)
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			connectorId: created.connector.id,
			nodeId: '868000000000001',
			label: 'Boîtier 1',
		})

		await expect(caller.connector.delete({ id: created.connector.id })).rejects.toMatchObject({
			code: 'CONFLICT',
			message: 'CONNECTOR_HAS_TRACKERS:1',
		})
		const [listed] = await caller.connector.list({ organizationId: org.id })
		expect(listed?.trackerCount).toBe(1)

		await caller.organizationTracker.delete({ id: device.id })
		await caller.connector.delete({ id: created.connector.id })
		expect(await caller.connector.list({ organizationId: org.id })).toHaveLength(0)
	})

	it('goes with its Organization', async () => {
		const { admin, org, created } = await setUp()
		await createCaller(admin.ctx).organization.delete({ id: org.id })
		const rows = await db.select().from(connectors).where(eq(connectors.id, created.connector.id))
		expect(rows).toHaveLength(0)
	})
})
