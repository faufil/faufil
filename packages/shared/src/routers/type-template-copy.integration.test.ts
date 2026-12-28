import { authMembers, db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function setup() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Type template copy op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { ctx, org, caller, operation }
}

async function addOperationMember(
	operationId: string,
	organizationId: string,
	role: 'EDITOR' | 'MEMBER',
) {
	const member = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId: member.userId,
		organizationId,
		role,
	})
	return createCaller(member.ctx)
}

describe('typeTemplateCopy (Héritage de Type on demand)', () => {
	it('copies a Template created after the Operation, at the end, without a link', async () => {
		const { org, caller, operation } = await setup()
		await caller.assetType.create({
			operationId: operation.id,
			name: 'Déjà là',
			profile: 'vehicle',
			icon: 'Car',
		})
		const template = await caller.assetTypeTemplate.create({
			organizationId: org.id,
			name: 'Bateau-pompe',
			profile: 'nautical',
			icon: 'Ship',
		})

		const choices = await caller.typeTemplateCopy.templates({
			operationId: operation.id,
			catalog: 'asset',
		})
		expect(choices.find((c) => c.id === template.id)).toMatchObject({
			name: 'Bateau-pompe',
			icon: 'Ship',
			alreadyPresent: false,
		})

		await caller.typeTemplateCopy.copyFromTemplates({
			operationId: operation.id,
			catalog: 'asset',
			templateIds: [template.id],
		})
		const types = await caller.assetType.list({ operationId: operation.id })
		const copy = types.at(-1)
		expect(copy).toMatchObject({ name: 'Bateau-pompe', profile: 'nautical', icon: 'Ship' })
		expect(copy?.id).not.toBe(template.id)

		// Changing the Template afterwards leaves the copy alone.
		await caller.assetTypeTemplate.update({ id: template.id, name: 'Renommé' })
		const after = await caller.assetType.list({ operationId: operation.id })
		expect(after.find((t) => t.id === copy?.id)?.name).toBe('Bateau-pompe')

		const again = await caller.typeTemplateCopy.templates({
			operationId: operation.id,
			catalog: 'asset',
		})
		expect(again.find((c) => c.id === template.id)?.alreadyPresent).toBe(false)
		await caller.assetTypeTemplate.update({ id: template.id, name: 'Bateau-pompe' })
		const named = await caller.typeTemplateCopy.templates({
			operationId: operation.id,
			catalog: 'asset',
		})
		expect(named.find((c) => c.id === template.id)?.alreadyPresent).toBe(true)
	})

	it('copies POI and Zone Templates with every field', async () => {
		const { org, caller, operation } = await setup()
		const poi = await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Roselière',
			icon: 'Waves',
			color: '#0d9488',
			dangerous: true,
		})
		const zone = await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Zone interdite',
			strokeColor: '#dc2626',
			strokeStyle: 'dashed',
			strokeWidth: 3,
			fillColor: '#fee2e2',
			defaultKind: 'interdite',
		})

		await caller.typeTemplateCopy.copyFromTemplates({
			operationId: operation.id,
			catalog: 'poi',
			templateIds: [poi.id],
		})
		await caller.typeTemplateCopy.copyFromTemplates({
			operationId: operation.id,
			catalog: 'zone',
			templateIds: [zone.id],
		})

		const poiTypes = await caller.poiType.list({ operationId: operation.id })
		expect(poiTypes.filter((t) => t.name === 'Roselière').at(-1)).toMatchObject({
			icon: 'Waves',
			color: '#0d9488',
			dangerous: true,
		})
		const zoneTypes = await caller.zoneType.list({ operationId: operation.id })
		expect(zoneTypes.filter((t) => t.name === 'Zone interdite').at(-1)).toMatchObject({
			strokeColor: '#dc2626',
			strokeStyle: 'dashed',
			strokeWidth: 3,
			fillColor: '#fee2e2',
			defaultKind: 'interdite',
		})
	})

	it("refuses another Organization's Template and copies nothing", async () => {
		const { caller, operation } = await setup()
		const other = await setup()
		const foreign = await other.caller.assetTypeTemplate.create({
			organizationId: other.org.id,
			name: 'Étranger',
			profile: 'vehicle',
			icon: 'Car',
		})
		const before = await caller.assetType.list({ operationId: operation.id })

		await expect(
			caller.typeTemplateCopy.copyFromTemplates({
				operationId: operation.id,
				catalog: 'asset',
				templateIds: [foreign.id],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		expect(await caller.assetType.list({ operationId: operation.id })).toHaveLength(before.length)
	})

	it('lets an Operation Editor copy from the Templates, not a Member', async () => {
		const { org, caller, operation } = await setup()
		const template = await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Point d’écoute',
			icon: 'Flag',
			color: '#ea580c',
			dangerous: false,
		})
		const editor = await addOperationMember(operation.id, org.id, 'EDITOR')
		const member = await addOperationMember(operation.id, org.id, 'MEMBER')
		const input = { operationId: operation.id, catalog: 'poi' as const, templateIds: [template.id] }

		await expect(member.typeTemplateCopy.copyFromTemplates(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			member.typeTemplateCopy.templates({ operationId: operation.id, catalog: 'poi' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(editor.typeTemplateCopy.copyFromTemplates(input)).resolves.toEqual({ copied: 1 })
	})

	it('saves a Type as a new Template at the end of the catalog, without a link', async () => {
		const { org, caller, operation } = await setup()
		await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Premier',
			strokeColor: '#000000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const type = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Secteur de comptage',
			strokeColor: '#2563eb',
			strokeStyle: 'solid',
			strokeWidth: 2,
			fillColor: null,
			defaultKind: 'information',
		})

		const { id } = await caller.typeTemplateCopy.saveAsTemplate({
			catalog: 'zone',
			typeId: type.id,
		})
		const templates = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		expect(templates.at(-1)).toMatchObject({
			id,
			name: 'Secteur de comptage',
			strokeColor: '#2563eb',
			defaultKind: 'information',
		})

		await caller.zoneType.update({ id: type.id, name: 'Modifié' })
		const after = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		expect(after.find((t) => t.id === id)?.name).toBe('Secteur de comptage')
	})

	it('refuses "Enregistrer comme modèle" to an Editor and to an Admin of another Organization', async () => {
		const { org, caller, operation } = await setup()
		const type = await caller.assetType.create({
			operationId: operation.id,
			name: 'Quad',
			profile: 'vehicle',
			icon: 'Car',
		})
		const input = { catalog: 'asset' as const, typeId: type.id }

		const editor = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: editor.userId,
			role: 'member',
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editor.userId,
			organizationId: org.id,
			role: 'ADMIN',
		})
		await expect(
			createCaller(editor.ctx).typeTemplateCopy.saveAsTemplate(input),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const otherAdmin = await setup()
		await expect(otherAdmin.caller.typeTemplateCopy.saveAsTemplate(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		const before = await caller.assetTypeTemplate.list({ organizationId: org.id })
		await caller.typeTemplateCopy.saveAsTemplate(input)
		expect(await caller.assetTypeTemplate.list({ organizationId: org.id })).toHaveLength(
			before.length + 1,
		)
	})
})
