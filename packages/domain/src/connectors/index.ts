import { z } from 'zod'

import {
	type ConnectorTypeDefinition,
	MAX_REPORT_INTERVAL_SECONDS,
	MIN_REPORT_INTERVAL_SECONDS,
} from './definition'
import { genericConnectorType } from './generic'
import { meshcoreConnectorType } from './meshcore'
import { traccarConnectorType } from './traccar'

export type { ConnectorCapabilities, ConnectorTypeDefinition } from './definition'
export { MAX_REPORT_INTERVAL_SECONDS, MIN_REPORT_INTERVAL_SECONDS } from './definition'
export * from './readings'

// The catalog. Add a type: one file next to `generic.ts`, one line here.
export const CONNECTOR_TYPES = [
	genericConnectorType,
	traccarConnectorType,
	meshcoreConnectorType,
] as const satisfies readonly ConnectorTypeDefinition[]

export type ConnectorType = (typeof CONNECTOR_TYPES)[number]['type']

export const connectorTypeSchema = z.enum(
	CONNECTOR_TYPES.map((definition) => definition.type) as [ConnectorType, ...ConnectorType[]],
)

export function connectorTypeDefinition(type: string): ConnectorTypeDefinition | undefined {
	return CONNECTOR_TYPES.find((definition) => definition.type === type)
}

// A Connector key starts with this prefix, so a leaked one is recognisable.
export const CONNECTOR_KEY_PREFIX = 'fck_'

export const reportIntervalSecondsSchema = z
	.number()
	.int()
	.min(MIN_REPORT_INTERVAL_SECONDS)
	.max(MAX_REPORT_INTERVAL_SECONDS)

const connectorNameSchema = z.string().trim().min(1).max(100)

// The key is never in this shape: it is shown once, by `create` and `regenerateKey`.
export const connectorSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	type: connectorTypeSchema,
	name: z.string(),
	enabled: z.boolean(),
	lastReadingAt: z.date().nullable(),
	createdAt: z.date(),
	trackerCount: z.number().int(),
})
export type Connector = z.infer<typeof connectorSchema>

export const createConnectorInputSchema = z.object({
	organizationId: z.string().uuid(),
	type: connectorTypeSchema,
	name: connectorNameSchema,
})
export type CreateConnectorInput = z.infer<typeof createConnectorInputSchema>

export const renameConnectorInputSchema = z.object({
	id: z.string().uuid(),
	name: connectorNameSchema,
})

export const setConnectorEnabledInputSchema = z.object({
	id: z.string().uuid(),
	enabled: z.boolean(),
})

// `create` and `regenerateKey`: the clear key, this one time only.
export const connectorWithKeySchema = z.object({
	connector: connectorSchema,
	key: z.string().startsWith(CONNECTOR_KEY_PREFIX),
})
// `create`: no key for a keyless type.
export const createdConnectorSchema = connectorWithKeySchema.extend({
	key: connectorWithKeySchema.shape.key.nullable(),
})
export type ConnectorWithKey = z.infer<typeof connectorWithKeySchema>
