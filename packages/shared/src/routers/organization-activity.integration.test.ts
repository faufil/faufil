import { pool } from '@faufil/db'
import { getActivity } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// A new Organization starts from an Activity, and « Ajouter depuis une
// activité » copies more Types later.
async function templates(
	ctx: Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx'],
	organizationId: string,
) {
	const caller = createCaller(ctx)
	const [poi, zone, asset] = await Promise.all([
		caller.poiTypeTemplate.list({ organizationId }),
		caller.zoneTypeTemplate.list({ organizationId }),
		caller.assetTypeTemplate.list({ organizationId }),
	])
	return { poi, zone, asset }
}

const tag = () => `ACT-${crypto.randomUUID()}`

describe('organization.create — Activity', () => {
	it('without an activity, seeds the Types shipped before Activities, in order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { poi, zone, asset } = await templates(ctx, org.id)

		expect(poi.map((t) => [t.name, t.icon, t.color, t.dangerous, t.position])).toEqual([
			['Poste de commandement', 'Flag', '#3b82f6', false, 0],
			['Poste de secours', 'Cross', '#22c55e', false, 1],
			['Zone dangereuse', 'AlertTriangle', '#ef4444', true, 2],
			['Point de rassemblement', 'Users', '#eab308', false, 3],
		])
		expect(zone.map((t) => [t.name, t.defaultKind, t.strokeStyle, t.fillColor])).toEqual([
			['Interdite', 'interdite', 'dashed', '#ef444433'],
			['Dangereuse', 'interdite', 'solid', '#f9731633'],
			['Information', 'information', 'solid', null],
		])
		expect(asset.map((t) => [t.name, t.profile, t.icon])).toEqual([
			['Piéton', 'pedestrian', 'Footprints'],
			['Véhicule', 'vehicle', 'Car'],
			['Véhicule lourd', 'heavy_vehicle', 'Truck'],
			['Nautique', 'nautical', 'Ship'],
			['Aérien', 'aerial', 'Plane'],
		])
	})

	it('with mountain-rescue, copies its 8 POI, 4 Zone and 5 Asset Types in order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createCaller(ctx).organization.create({
			name: 'Secours en montagne',
			tag: tag(),
			activity: 'mountain-rescue',
		})
		const { poi, zone, asset } = await templates(ctx, org.id)
		const catalogue = getActivity('mountain-rescue')

		expect(poi.map((t) => t.name)).toEqual(catalogue.poiTypes.map((t) => t.name.fr))
		expect(zone.map((t) => t.name)).toEqual(catalogue.zoneTypes.map((t) => t.name.fr))
		expect(asset.map((t) => t.name)).toEqual(catalogue.assetTypes.map((t) => t.name.fr))
		expect([poi.length, zone.length, asset.length]).toEqual([8, 4, 5])
		expect(poi.map((t) => t.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])

		const kind = (name: string) => zone.find((t) => t.name === name)?.defaultKind
		expect(kind('Pente à éviter')).toBe('interdite')
		expect(kind('Avalanche')).toBe('information')
		expect(poi.find((t) => t.name === 'Danger')?.dangerous).toBe(true)
	})

	it("with locale 'en', names every Type in English", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createCaller(ctx).organization.create({
			name: 'Mountain rescue',
			tag: tag(),
			activity: 'mountain-rescue',
			locale: 'en',
		})
		const { poi, zone, asset } = await templates(ctx, org.id)
		const catalogue = getActivity('mountain-rescue')

		expect(poi.map((t) => t.name)).toEqual(catalogue.poiTypes.map((t) => t.name.en))
		expect(zone.map((t) => t.name)).toEqual(catalogue.zoneTypes.map((t) => t.name.en))
		expect(asset.map((t) => t.name)).toEqual(catalogue.assetTypes.map((t) => t.name.en))
	})

	it('refuses an unknown activity before creating anything', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)
		await expect(
			caller.organization.create({
				name: 'Tricot',
				tag: tag(),
				// @ts-expect-error — not an Activity
				activity: 'knitting',
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await caller.organization.list()).toEqual([])
	})
})

describe('organization.addTypesFromActivity', () => {
	const selection = {
		activity: 'mountain-rescue' as const,
		locale: 'fr' as const,
		poiTypeKeys: getActivity('mountain-rescue')
			.poiTypes.slice(0, 2)
			.map((t) => t.key),
		zoneTypeKeys: getActivity('mountain-rescue').zoneTypes.map((t) => t.key),
		assetTypeKeys: [] as string[],
	}

	it('adds the chosen Types at the end, and a second call adds nothing', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const before = await templates(ctx, org.id)

		const first = await caller.organization.addTypesFromActivity({
			organizationId: org.id,
			...selection,
		})
		const after = await templates(ctx, org.id)
		const catalogue = getActivity('mountain-rescue')
		const newZones = catalogue.zoneTypes.filter(
			(t) => !before.zone.some((existing) => existing.name === t.name.fr),
		)

		expect(first).toEqual({ poiTypes: 2, zoneTypes: newZones.length, assetTypes: 0 })
		expect(after.poi.map((t) => t.name)).toEqual([
			...before.poi.map((t) => t.name),
			...catalogue.poiTypes.slice(0, 2).map((t) => t.name.fr),
		])
		expect(after.poi.map((t) => t.position)).toEqual(after.poi.map((_, index) => index))
		expect(after.zone.map((t) => t.name)).toEqual([
			...before.zone.map((t) => t.name),
			...newZones.map((t) => t.name.fr),
		])

		const second = await caller.organization.addTypesFromActivity({
			organizationId: org.id,
			...selection,
		})
		expect(second).toEqual({ poiTypes: 0, zoneTypes: 0, assetTypes: 0 })
		expect(await templates(ctx, org.id)).toEqual(after)
	})

	it('skips a name already in the list, ignoring case, accents and language', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const first = getActivity('mountain-rescue').poiTypes[0]
		if (!first) throw new Error('mountain-rescue has POI Types')
		await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: first.name.en.toUpperCase(),
			icon: 'Flag',
			color: '#000000',
		})

		const result = await caller.organization.addTypesFromActivity({
			organizationId: org.id,
			activity: 'mountain-rescue',
			locale: 'fr',
			poiTypeKeys: [first.key],
		})
		expect(result.poiTypes).toBe(0)
	})

	it('refuses a Member without rights on the Modèles', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { userId, ctx: memberCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, userId, 'MEMBER')

		await expect(
			createCaller(memberCtx).organization.addTypesFromActivity({
				organizationId: org.id,
				...selection,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('refuses a key that is not in the Activity', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await expect(
			createCaller(ctx).organization.addTypesFromActivity({
				organizationId: org.id,
				activity: 'general',
				locale: 'fr',
				poiTypeKeys: ['avalanche-probe'],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})
})
