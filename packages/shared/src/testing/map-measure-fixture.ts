// An Operation with Moyens on foot, by car and in the air, for « Mesurer ».
import { assetPositions, assets, db, eq, operationMembers } from '@faufil/db'
import type { ZoneGeometry } from '@faufil/domain'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './router-harness'

export const square = (lon: number, lat: number): ZoneGeometry => ({
	type: 'Polygon',
	coordinates: [
		[
			[lon, lat],
			[lon + 0.001, lat],
			[lon + 0.001, lat + 0.001],
			[lon, lat + 0.001],
			[lon, lat],
		],
	],
})

export async function setUpMeasureFixture() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const admin = createCaller(ctx)
	const { operation, asset: first } = await createOperationWithAssetAs(ctx, org.id)
	const typeOf = (profile: 'pedestrian' | 'vehicle' | 'aerial') =>
		admin.assetType.create({ operationId: operation.id, name: profile, profile, icon: 'Car' })
	const [foot, car, aerial] = await Promise.all([
		typeOf('pedestrian'),
		typeOf('vehicle'),
		typeOf('aerial'),
	])
	await db.update(assets).set({ assetTypeId: foot.id }).where(eq(assets.id, first.id))
	const makeAsset = async (name: string, assetTypeId: string, lat: number | null) => {
		const asset = await admin.asset.create({
			name,
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId: first.statusId,
		})
		if (lat !== null) await place(asset.id, lat)
		return asset
	}
	const place = (assetId: string, lat: number) =>
		db
			.insert(assetPositions)
			.values({ assetId, operationId: operation.id, lat, lon: 5, lastCapturedAt: new Date() })
	await place(first.id, 45)
	const walker = first
	const car1 = await makeAsset('Voiture 1', car.id, 45.02)
	const car2 = await makeAsset('Voiture 2', car.id, 45.05)
	const drone = await makeAsset('Drone', aerial.id, 45.01)
	const unplaced = await makeAsset('Sans position', car.id, null)
	return { ctx, org, operation, walker, car1, car2, drone, unplaced, types: { car } }
}

// The member's own context, to make a caller from.
export async function addMeasureMember(operationId: string, organizationId: string, role: string) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId,
		organizationId,
		role: role as 'MEMBER',
	})
	return ctx
}
