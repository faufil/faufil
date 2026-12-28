// What `/v1` accepts to create a training Operation in one call, and what
// it answers. Objects refer to each other by a `key` the caller picks, unique per list:
// an asset names its type and its Team, a character its asset.
import { ICON_NAMES, TRAINING_CHARACTERS_MAX } from '@faufil/domain'
import { z } from 'zod/v4'

import { featureSchema, zonesSchema } from './schemas'

const key = z.string().trim().min(1).max(100)
const name = z.string().trim().min(1).max(200)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const icon = z.enum(ICON_NAMES).meta({ description: 'An icon of the App Coordination.' })
const zoneKind = z.enum(['interdite', 'information'])
const ref = (what: string) => key.meta({ description: `The \`key\` of ${what} in this request.` })

export const trainingOrganizationsSchema = z.object({
	organizations: z.array(z.object({ id: z.guid(), name: z.string(), tag: z.string() })),
})

const settings = z.object({
	sosEnabled: z.boolean().optional(),
	fieldRepliesEnabled: z.boolean().optional(),
	soloOutingEnabled: z.boolean().optional(),
})

const assetType = z.object({
	key,
	name,
	profile: z.enum(['pedestrian', 'vehicle', 'heavy_vehicle', 'nautical', 'aerial']),
	icon,
})
const poiType = z.object({ key, name, icon, color, dangerous: z.boolean().optional() })
const zoneType = z.object({
	key,
	name,
	strokeColor: color,
	strokeStyle: z.enum(['solid', 'dashed']),
	strokeWidth: z.number().int().min(1).max(20),
	fillColor: color.nullable().optional(),
	defaultKind: zoneKind.optional(),
})
const team = z.object({ key, name })
const asset = z.object({
	key,
	name,
	type: ref('an asset type'),
	team: ref('a Team').optional().meta({ description: 'Omitted: the asset has no Team.' }),
})
const poi = z.object({
	name,
	type: ref('a POI type'),
	lat: z.number().min(-90).max(90),
	lon: z.number().min(-180).max(180),
	dangerous: z.boolean().optional(),
})
const zone = z.object({
	name,
	type: ref('a zone type'),
	kind: zoneKind.optional(),
	geometry: zonesSchema.shape.zones.element.shape.geometry,
})
const feature = z.object({
	geometry: featureSchema.shape.geometry,
	name: z.string().trim().max(200).optional(),
	description: z.string().max(10_000).optional(),
	properties: z.record(z.string().min(1).max(100), z.string().max(1000)).optional(),
})
const layer = z.object({
	name,
	color: color.optional(),
	features: z.array(feature).max(1000).optional(),
})
const character = z.object({ key, name, asset: ref('an asset') })

export const createTrainingOperationBodySchema = z.object({
	organizationId: z.guid(),
	name,
	settings: settings.optional(),
	assetTypes: z.array(assetType).max(50).optional(),
	poiTypes: z.array(poiType).max(50).optional(),
	zoneTypes: z.array(zoneType).max(50).optional(),
	teams: z.array(team).max(50).optional(),
	assets: z.array(asset).max(100).optional(),
	pois: z.array(poi).max(500).optional(),
	zones: z.array(zone).max(200).optional(),
	layers: z.array(layer).max(20).optional(),
	characters: z.array(character).max(TRAINING_CHARACTERS_MAX).optional(),
})
export type CreateTrainingOperationBody = z.infer<typeof createTrainingOperationBodySchema>

const ids = z.record(z.string(), z.guid()).meta({ description: 'The id of each `key`.' })

export const trainingOperationCreatedSchema = z.object({
	operation: z.object({
		id: z.guid(),
		name: z.string(),
		url: z.string().meta({ description: 'Where the person opens it in the App Coordination.' }),
	}),
	assetTypes: ids,
	poiTypes: ids,
	zoneTypes: ids,
	teams: ids,
	assets: ids,
	characters: z
		.record(z.string(), z.string())
		.meta({ description: 'The user id of each character `key`.' }),
	pois: z.array(z.guid()).meta({ description: 'In the order sent.' }),
	zones: z.array(z.guid()).meta({ description: 'In the order sent.' }),
	layers: z.array(z.object({ id: z.guid(), features: z.array(z.guid()) })),
})
export type TrainingOperationCreated = z.infer<typeof trainingOperationCreatedSchema>
