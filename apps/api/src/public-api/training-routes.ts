// An Application with `training:write` creates a whole training Operation
// in one call, for the person. Everything goes through the internal procedures, as the
// person, so their role checks and the Journal apply. The server sets the type: `TRAINING`.
//
// All or nothing: the procedures each commit on their own, so a failure part way deletes
// the Operation, which takes its content and its Personnages with it (`deleteOperation`).
import { getWebOrigin } from '@faufil/shared'
import { TRPCError } from '@trpc/server'
import { z } from 'zod/v4'

import { route } from './route'
import { trainingPlayRoutes } from './training-play-routes'
import {
	type CreateTrainingOperationBody,
	type TrainingOperationCreated,
	createTrainingOperationBodySchema,
	trainingOperationCreatedSchema,
	trainingOrganizationsSchema,
} from './training-schemas'
import { type InternalCaller, applicationProcedure } from './trpc'

function badRequest(message: string): never {
	throw new TRPCError({ code: 'BAD_REQUEST', message })
}

function keysOf(list: { key: string }[] | undefined, field: string): Set<string> {
	const keys = new Set<string>()
	for (const { key } of list ?? []) {
		if (keys.has(key)) badRequest(`${field}: the key "${key}" is used twice.`)
		keys.add(key)
	}
	return keys
}

function requireRefs(
	list: Record<string, unknown>[] | undefined,
	field: string,
	keys: Set<string>,
) {
	for (const [index, item] of (list ?? []).entries()) {
		const value = item[field]
		if (typeof value === 'string' && !keys.has(value)) {
			badRequest(`${field}: no key "${value}" for item ${index}.`)
		}
	}
}

// Every `key` is unique in its list and every reference names one, checked before
// anything is created.
export function checkTrainingReferences(body: CreateTrainingOperationBody): void {
	const assetKeys = keysOf(body.assets, 'assets')
	keysOf(body.characters, 'characters')
	requireRefs(body.assets, 'assets.type', keysOf(body.assetTypes, 'assetTypes'))
	requireRefs(body.assets, 'assets.team', keysOf(body.teams, 'teams'))
	requireRefs(body.pois, 'pois.type', keysOf(body.poiTypes, 'poiTypes'))
	requireRefs(body.zones, 'zones.type', keysOf(body.zoneTypes, 'zoneTypes'))
	requireRefs(body.characters, 'characters.asset', assetKeys)
}

async function createEach<T extends { key: string }>(
	items: T[] | undefined,
	create: (item: T) => Promise<{ id: string }>,
): Promise<Record<string, string>> {
	const ids: Record<string, string> = {}
	for (const item of items ?? []) ids[item.key] = (await create(item)).id
	return ids
}

async function createTypes(
	internal: InternalCaller,
	operationId: string,
	body: CreateTrainingOperationBody,
) {
	const assetTypes = await createEach(body.assetTypes, ({ key, ...type }) =>
		internal.assetType.create({ operationId, ...type }),
	)
	const poiTypes = await createEach(body.poiTypes, ({ key, ...type }) =>
		internal.poiType.create({ operationId, ...type }),
	)
	const zoneTypes = await createEach(body.zoneTypes, ({ key, ...type }) =>
		internal.zoneType.create({ operationId, ...type }),
	)
	return { assetTypes, poiTypes, zoneTypes }
}

async function createLayers(
	internal: InternalCaller,
	operationId: string,
	body: CreateTrainingOperationBody,
) {
	const layers: TrainingOperationCreated['layers'] = []
	for (const { features, ...fields } of body.layers ?? []) {
		const layer = await internal.layer.create({ operationId, ...fields })
		const featureIds: string[] = []
		for (const feature of features ?? []) {
			featureIds.push((await internal.layer.createFeature({ layerId: layer.id, ...feature })).id)
		}
		layers.push({ id: layer.id, features: featureIds })
	}
	return layers
}

type Ids = Record<string, string>

async function createAssets(
	internal: InternalCaller,
	operation: { id: string; organizationId: string },
	body: CreateTrainingOperationBody,
	refs: { assetTypes: Ids; teams: Ids },
) {
	const statuses = await internal.assetStatus.list({ operationId: operation.id })
	const status = statuses.find((row) => row.code === 'available') ?? statuses[0]
	if (!status) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
	return createEach(body.assets, (asset) =>
		internal.asset.create({
			operationId: operation.id,
			organizationId: operation.organizationId,
			name: asset.name,
			assetTypeId: refs.assetTypes[asset.type] ?? '',
			teamId: asset.team ? refs.teams[asset.team] : undefined,
			statusId: status.id,
		}),
	)
}

async function createCharacters(
	internal: InternalCaller,
	operationId: string,
	body: CreateTrainingOperationBody,
	assets: Ids,
) {
	const characters: Ids = {}
	for (const character of body.characters ?? []) {
		const { userId } = await internal.training.addCharacter({ operationId, name: character.name })
		const assetId = assets[character.asset] ?? ''
		await internal.assignment.assign({ operationId, userId, assetId })
		characters[character.key] = userId
	}
	return characters
}

async function createPlaces(
	internal: InternalCaller,
	operationId: string,
	body: CreateTrainingOperationBody,
	refs: { poiTypes: Ids; zoneTypes: Ids },
) {
	const pois: string[] = []
	for (const { type, ...poi } of body.pois ?? []) {
		const poiTypeId = refs.poiTypes[type] ?? ''
		pois.push((await internal.poi.create({ operationId, poiTypeId, ...poi })).id)
	}
	const zones: string[] = []
	for (const { type, kind, ...zone } of body.zones ?? []) {
		const zoneTypeId = refs.zoneTypes[type] ?? ''
		zones.push((await internal.zone.create({ operationId, zoneTypeId, type: kind, ...zone })).id)
	}
	return { pois, zones }
}

// The Operation's content, in the order the references need.
async function fill(
	internal: InternalCaller,
	operation: { id: string; organizationId: string },
	body: CreateTrainingOperationBody,
): Promise<Omit<TrainingOperationCreated, 'operation'>> {
	const operationId = operation.id
	const types = await createTypes(internal, operationId, body)
	const teams = await createEach(body.teams, ({ name }) =>
		internal.team.create({ operationId, organizationId: operation.organizationId, name }),
	)
	const assets = await createAssets(internal, operation, body, { ...types, teams })
	const characters = await createCharacters(internal, operationId, body, assets)
	const places = await createPlaces(internal, operationId, body, types)
	const layers = await createLayers(internal, operationId, body)
	return { ...types, teams, assets, characters, ...places, layers }
}

function operationUrl(operationId: string): string {
	return `${getWebOrigin().replace(/\/$/, '')}/operations/${operationId}`
}

export const trainingRoutes = {
	...trainingPlayRoutes,
	trainingOrganizations: applicationProcedure
		.meta(
			route(
				'training:write',
				'/training-organizations',
				'The Organizations where the person may create a training Operation.',
				'training',
			),
		)
		.input(z.object({}))
		.output(trainingOrganizationsSchema)
		.query(async ({ ctx }) => ({ organizations: await ctx.internal.training.organizations({}) })),

	createTrainingOperation: applicationProcedure
		.meta(
			route(
				'training:write',
				'/training-operations',
				'Create an open training Operation, its content and its characters.',
				'training',
				'POST',
			),
		)
		.input(createTrainingOperationBodySchema)
		.output(trainingOperationCreatedSchema)
		.mutation(async ({ ctx, input }) => {
			const internal = ctx.internal
			checkTrainingReferences(input)
			await internal.training.checkStart({ organizationId: input.organizationId })
			const operation = await internal.operation.create({
				name: input.name,
				owningOrganizationId: input.organizationId,
				type: 'TRAINING',
			})
			try {
				await internal.training.register({ operationId: operation.id })
				const target = { id: operation.id, organizationId: input.organizationId }
				const created = await fill(internal, target, input)
				await internal.operation.update({ id: operation.id, ...input.settings, status: 'ACTIVE' })
				return {
					operation: { id: operation.id, name: operation.name, url: operationUrl(operation.id) },
					...created,
				}
			} catch (error) {
				await internal.operation.delete({ id: operation.id }).catch((cleanup: unknown) => {
					console.error('[v1] training Operation left after a failed creation', cleanup)
				})
				throw error
			}
		}),
}
