// -§7: the public description of each object, written once with `zod/v4`
// and apart from the internal schemas, so `/v1` stays stable when the apps change. An
// output is parsed against these schemas, so a field the internal procedure adds never
// leaves `/v1`. Add a field, never remove one or change its meaning.
import { APPLICATION_PERMISSIONS } from '@faufil/domain'
import { z } from 'zod/v4'

const instant = z.iso.datetime()
const lonLat = z.tuple([z.number(), z.number()]).meta({ description: '[longitude, latitude]' })
const polygon = z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(lonLat)) })

export const permissionSchema = z.enum(APPLICATION_PERMISSIONS)

export const meSchema = z.object({
	user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
	applicationId: z.string(),
	permissions: z.array(permissionSchema),
})

export const operationSchema = z.object({
	id: z.guid(),
	name: z.string(),
	status: z.string(),
	type: z.string(),
	role: z.string().meta({ description: "The person's role in this Operation." }),
	perimeter: z
		.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number() })
		.nullable(),
	activatedAt: instant.nullable(),
	plannedEndAt: instant.nullable(),
	closedAt: instant.nullable(),
	createdAt: instant,
	updatedAt: instant,
})

const style = {
	color: z.string().nullable(),
	strokeWidth: z.number().nullable(),
	fillOpacity: z.number().nullable(),
}

export const layerSchema = z.object({
	id: z.guid(),
	parentLayerId: z.guid().nullable(),
	name: z.string(),
	position: z.number().int(),
	...style,
	defaultVisible: z.boolean(),
	createdAt: instant,
	updatedAt: instant,
})

export const featureSchema = z.object({
	id: z.guid(),
	layerId: z.guid(),
	geometry: z.discriminatedUnion('type', [
		z.object({ type: z.literal('Point'), coordinates: lonLat }),
		z.object({ type: z.literal('LineString'), coordinates: z.array(lonLat) }),
		polygon,
	]),
	name: z.string(),
	description: z.string(),
	properties: z.record(z.string(), z.string()),
	...style,
	position: z.number().int(),
	createdAt: instant,
	updatedAt: instant,
})

export const sourceSchema = z.object({
	id: z.guid(),
	layerId: z.guid().nullable(),
	kind: z.string(),
	name: z.string(),
	sourceLabel: z.string(),
	urlTemplate: z.string(),
	attribution: z.string(),
	defaultOpacity: z.number(),
	defaultVisible: z.boolean(),
	position: z.number().int(),
	createdAt: instant,
})

export const layerLinkSchema = z.object({
	layerId: z.guid(),
	sourceKind: z.string(),
	sourceFormat: z.string(),
	sourceUrl: z.string().nullable(),
	originalName: z.string(),
	featureCount: z.number().int(),
	status: z.string(),
	errorMessage: z.string().nullable(),
	refreshedAt: instant.nullable(),
	createdAt: instant,
})

export const layersSchema = z.object({
	layers: z.array(layerSchema),
	features: z.array(featureSchema),
	sources: z.array(sourceSchema),
	links: z.array(layerLinkSchema),
})

const point = {
	assetId: z.guid(),
	lat: z.number(),
	lon: z.number(),
	heading: z.number().nullable(),
	speed: z.number().nullable(),
}

export const positionSchema = z.object({
	...point,
	assetName: z.string(),
	assetTypeName: z.string(),
	accuracy: z.number().nullable(),
	lastCapturedAt: instant,
})

export const historyInputSchema = z.object({
	id: z.guid(),
	assetId: z.guid(),
	since: instant,
	until: instant.optional(),
})

export const historySchema = z.object({
	points: z.array(z.object({ ...point, capturedAt: instant })),
	truncated: z.boolean().meta({ description: 'Some points of the window were left out.' }),
})

export const poisSchema = z.object({
	pois: z.array(
		z.object({
			id: z.guid(),
			name: z.string(),
			poiTypeId: z.guid(),
			lat: z.number().nullable(),
			lon: z.number().nullable(),
			address: z.string().nullable(),
			dangerous: z.boolean(),
			temporary: z.boolean(),
			createdAt: instant,
			updatedAt: instant,
		}),
	),
	types: z.array(
		z.object({
			id: z.guid(),
			name: z.string(),
			icon: z.string(),
			color: z.string(),
			dangerous: z.boolean(),
			position: z.number().int(),
		}),
	),
})

export const zonesSchema = z.object({
	zones: z.array(
		z.object({
			id: z.guid(),
			name: z.string(),
			type: z.string(),
			zoneTypeId: z.guid(),
			geometry: polygon,
			status: z.string(),
			createdAt: instant,
			updatedAt: instant,
		}),
	),
	types: z.array(
		z.object({
			id: z.guid(),
			name: z.string(),
			strokeColor: z.string(),
			strokeStyle: z.string(),
			strokeWidth: z.number(),
			fillColor: z.string().nullable(),
			defaultKind: z.string(),
			position: z.number().int(),
		}),
	),
})

export const operationIdInputSchema = z.object({ id: z.guid() })
