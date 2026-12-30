import {
	MESHCORE_REGIONS,
	OPERATION_NETWORKS,
	POSITION_INTERVAL_SECONDS,
	WORLD_REGIONS,
} from '@faufil/meshcore'
import { z } from 'zod'

const operationNetworkSchema = z.enum(OPERATION_NETWORKS)
const meshcoreRegionSchema = z
	.string()
	.refine((region) => MESHCORE_REGIONS.includes(region), 'unknown MeshCore region')

export const meshcoreConnectorSettingsSchema = z.object({
	connectorId: z.string().uuid(),
	enabled: z.boolean(),
	worldRegion: z.enum(WORLD_REGIONS),
	positionIntervalSeconds: z.number().int(),
})

export const updateMeshcoreConnectorSettingsInputSchema = z.object({
	organizationId: z.string().uuid(),
	worldRegion: z.enum(WORLD_REGIONS),
	positionIntervalSeconds: z
		.number()
		.int()
		.min(POSITION_INTERVAL_SECONDS.min)
		.max(POSITION_INTERVAL_SECONDS.max)
		.multipleOf(60), // Whole minutes, as the app offers them
})

export const operationMeshcoreSettingsSchema = z.object({
	// The owning Organization's Connector, the one that counts for a shared Opération.
	connectorEnabled: z.boolean(),
	// False when the instance has no `DATA_ENCRYPTION_KEY`: no channel can be made.
	secretsAvailable: z.boolean(),
	network: operationNetworkSchema,
	meshcoreRegion: z.string(),
	// The rhythm the phones use on this network.
	positionIntervalSeconds: z.number().int(),
	channelName: z.string().nullable(),
	channelCreatedAt: z.date().nullable(),
})
export type OperationMeshcoreSettings = z.infer<typeof operationMeshcoreSettingsSchema>

export const setOperationNetworkInputSchema = z.object({
	operationId: z.string().uuid(),
	network: operationNetworkSchema,
	meshcoreRegion: meshcoreRegionSchema.optional(),
})

export const meshcoreMissionContextSchema = z.object({
	channelName: z.string(),
	// The 16-byte channel secret, base64.
	channelKey: z.string(),
	network: operationNetworkSchema,
	radio: z.object({
		frequencyKhz: z.number().int(),
		bandwidthHz: z.number().int(),
		spreadingFactor: z.number().int(),
		codingRate: z.number().int(),
		relay: z.boolean(),
	}),
	// The flood scope every packet carries; null on our own network.
	meshcoreRegion: z.string().nullable(),
	positionIntervalSeconds: z.number().int(),
})
export type MeshcoreMissionContext = z.infer<typeof meshcoreMissionContextSchema>

const shortText = z.string().trim().min(1).max(100)

export const declareLinkedBeaconInputSchema = z.object({
	operationId: z.string().uuid(),
	phoneId: z.string().min(1).max(200),
	type: z.literal('meshcore'),
	name: shortText,
	model: shortText.nullable(),
	firmwareVersion: shortText.nullable(),
	batteryPercent: z.number().int().min(0).max(100).nullable(),
	channelOk: z.boolean(),
	connected: z.boolean(),
	reportedAt: z.coerce.date(),
})

export const linkedBeaconSchema = z.object({
	userId: z.string(),
	userName: z.string(),
	type: z.string(),
	name: z.string(),
	model: z.string().nullable(),
	firmwareVersion: z.string().nullable(),
	batteryPercent: z.number().int().nullable(),
	channelOk: z.boolean(),
	connected: z.boolean(),
	reportedAt: z.date(),
})
