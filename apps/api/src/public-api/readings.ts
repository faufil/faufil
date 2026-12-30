// `POST /v1/readings`: where third-party hardware sends its readings, with a Connector key
// (`Authorization: Bearer fck_…`). The key gives the Connector, its type the translation
// function. A Connector key opens no other route, and an Application token does not open
// this one. The body is never written to a log: it holds positions.
import {
	CONNECTOR_KEY_PREFIX,
	MAX_READINGS_PER_CALL,
	READING_RESULTS,
	connectorTypeDefinition,
} from '@faufil/domain'
import { createRateLimiter, findConnectorByKey, ingestConnectorReadings } from '@faufil/shared'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { OpenAPIObject } from 'trpc-to-openapi'
import { z } from 'zod/v4'

import { presentedToken } from './caller'
import { documentWithPermissions } from './document-permissions'

export const READINGS_PATH = '/readings'

// Proposed, not measured. Not the 120 calls a minute of the Applications: Traccar
// makes one call per position.
export const READINGS_PER_KEY_PER_MINUTE = 3000
const keyLimiter = createRateLimiter({ windowMs: 60_000, max: READINGS_PER_KEY_PER_MINUTE })

// For the tests: start each one with an empty counter.
export function resetReadingKeyLimit(): void {
	keyLimiter.reset()
}

// Counts every reading of the call; over the limit, the call takes none of them.
function takeReadings(connectorId: string, count: number): boolean {
	for (let taken = 0; taken < count; taken++) {
		if (keyLimiter(connectorId)) continue
		for (let i = 0; i < taken; i++) keyLimiter.release(connectorId)
		return false
	}
	return true
}

type RefusalStatus = 400 | 401 | 403 | 413 | 429

function refusal(c: Context, status: RefusalStatus, code: string, message: string) {
	return c.json({ code, message }, status)
}

// 200 readings fit well under 1 MB. Also counts a body sent without a Content-Length.
export const readingsBodyLimit = bodyLimit({
	maxSize: 1024 * 1024,
	onError: (c) => refusal(c, 413, 'PAYLOAD_TOO_LARGE', 'The body is too large.'),
})

const BAD_BODY = `The body must be a JSON object with 1 to ${MAX_READINGS_PER_CALL} \`readings\`.`
export async function sendReadings(c: Context): Promise<Response> {
	const token = presentedToken(c.req.raw.headers)
	const connector = token ? await findConnectorByKey(token) : null
	if (!connector) return refusal(c, 401, 'UNAUTHORIZED', 'A valid Connector key is required.')
	const type = connectorTypeDefinition(connector.type)
	if (!connector.enabled || !type?.readReadings) {
		return refusal(c, 403, 'CONNECTOR_DISABLED', 'This Connector does not take readings.')
	}
	const body: unknown = await c.req.json().catch(() => undefined)
	const readings = body === undefined ? null : type.readReadings(body)
	const badBody = type.type === 'generic' ? BAD_BODY : `The body is not a ${type.name} message.`
	if (!readings) return refusal(c, 400, 'BAD_REQUEST', badBody)
	if (!takeReadings(connector.id, readings.length)) {
		const retryAfter = String(Math.ceil(keyLimiter.retryAfterMs(connector.id) / 1000))
		c.header('retry-after', retryAfter)
		return refusal(c, 429, 'TOO_MANY_REQUESTS', 'Too many readings with this key.')
	}
	const results = await ingestConnectorReadings(connector.id, readings)
	return c.json({ results: results.map((status) => ({ status })) })
}

// The description of the common format, apart from the parsing schema in @faufil/domain.
const readingSchema = z.object({
	deviceId: z.string().meta({ description: "The device's identifier: IMEI, Traccar id…" }),
	deviceName: z.string().optional(),
	lat: z.number().min(-90).max(90),
	lon: z.number().min(-180).max(180),
	capturedAt: z.iso.datetime({ offset: true }),
	accuracy: z.number().min(0.01).max(50_000).optional().meta({ description: 'Metres.' }),
	heading: z.number().min(0).max(360).optional().meta({ description: 'Degrees.' }),
	speed: z.number().min(0).max(150).optional().meta({ description: 'Metres per second.' }),
	altitude: z
		.number()
		.min(-1000)
		.max(100_000)
		.optional()
		.meta({ description: 'Metres, accepted and not kept yet.' }),
	batteryLevel: z.number().int().min(0).max(100).optional().meta({ description: 'Percent.' }),
})
const bodySchema = z.object({
	readings: z.array(readingSchema).min(1).max(MAX_READINGS_PER_CALL),
})
const responseSchema = z.object({
	results: z.array(z.object({ status: z.enum(READING_RESULTS) })),
})

const errorBody = {
	type: 'object',
	properties: { code: { type: 'string' }, message: { type: 'string' } },
	required: ['code', 'message'],
}
const ERRORS = {
	400: 'Unreadable body',
	401: 'Connector key not provided or wrong',
	403: 'Connector disabled',
	413: 'Body too large',
	429: 'Too many readings',
}

function jsonSchema(schema: z.ZodType): Record<string, unknown> {
	const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>
	return rest
}

type PathItem = NonNullable<OpenAPIObject['paths']>[string]

export function sendReadingsOperation(): PathItem {
	return {
		post: {
			operationId: 'sendReadings',
			summary: 'Send the readings of devices enrolled in a Connector.',
			description: `Authenticate with the Connector's key: \`Authorization: Bearer ${CONNECTOR_KEY_PREFIX}…\`. Each reading has \`deviceId\`, \`lat\`, \`lon\`, \`capturedAt\` (ISO 8601), and optionally \`deviceName\`, \`accuracy\` (m, 30 when absent), \`heading\` (degrees), \`speed\` (m/s), \`altitude\` (m, not kept yet), \`batteryLevel\` (%). One result per reading, in order: ${READING_RESULTS.map((r) => `\`${r}\``).join(', ')}. A refused reading does not stop the others.`,
			tags: ['connectors'],
			security: [{ ConnectorKey: [] }],
			requestBody: {
				required: true,
				content: { 'application/json': { schema: jsonSchema(bodySchema) } },
			},
			responses: {
				'200': {
					description: 'Successful response',
					content: { 'application/json': { schema: jsonSchema(responseSchema) } },
				},
				...Object.fromEntries(
					Object.entries(ERRORS).map(([status, description]) => [
						status,
						{ description, content: { 'application/json': { schema: errorBody } } },
					]),
				),
			},
		},
	}
}

// The `/v1` document with this route and its key, which trpc-to-openapi cannot describe.
export const documentWithReadings: typeof documentWithPermissions = (router, options) => {
	const document = documentWithPermissions(router, options)
	document.paths = { ...document.paths, [READINGS_PATH]: sendReadingsOperation() }
	document.components = {
		...document.components,
		securitySchemes: {
			...document.components?.securitySchemes,
			ConnectorKey: { type: 'http', scheme: 'bearer', description: 'A Connector key.' },
		},
	}
	return document
}
