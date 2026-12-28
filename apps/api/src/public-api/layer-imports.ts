// Importing a file into a layer through `/v1`, in two steps as in the
// App Coordination: send the file and read its summary, then commit the `stageId`. Both
// call the layer import service with the person of the token, after the same checks.
//
// The upload is a Hono route (multipart), described by hand in the OpenAPI document; the
// commit is JSON, a tRPC route like the others. A refusal of the service answers
// `{ code, message, reason }`, `reason` being the import's own code (`unreadable`, ...).
import { LAYER_IMPORT_FILE_FORMATS, LayerImportError } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import type { TRPC_ERROR_CODE_KEY } from '@trpc/server/rpc'
import type { Context } from 'hono'
import { type OpenAPIObject, generateOpenApiDocument } from 'trpc-to-openapi'
import { z } from 'zod/v4'

import { layerImportService } from '../layer-import'
import { STATUS_BY_CODE } from '../layer-import/routes'
import { MAX_DOWNLOAD_BYTES } from '../layer-import/source'
import { mayWriteLayers } from '../layer-write-check'
import { applicationOf, presentedToken } from './caller'
import { route } from './route'
import { requireLayerIn } from './scope'
import { applicationProcedure } from './trpc'

export const UPLOAD_PATH = '/operations/{id}/layer-imports'
const COMMIT_PATH = `${UPLOAD_PATH}/{stageId}/commit` as const

const TRPC_CODE_BY_STATUS: Record<number, TRPC_ERROR_CODE_KEY> = {
	400: 'BAD_REQUEST',
	404: 'NOT_FOUND',
	409: 'CONFLICT',
	// A stage that expired is gone, like one that never existed.
	410: 'NOT_FOUND',
	413: 'PAYLOAD_TOO_LARGE',
	422: 'UNPROCESSABLE_CONTENT',
	502: 'BAD_GATEWAY',
	504: 'GATEWAY_TIMEOUT',
}
function trpcCodeOf(error: LayerImportError): TRPC_ERROR_CODE_KEY {
	return TRPC_CODE_BY_STATUS[STATUS_BY_CODE[error.code]] ?? 'BAD_REQUEST'
}

// The `reason` of an error body: the import's code, when the import refused.
export function importReason(error: { cause?: unknown }): string | undefined {
	return error.cause instanceof LayerImportError ? error.cause.code : undefined
}

function asTrpcError(error: unknown): unknown {
	if (!(error instanceof LayerImportError)) return error
	return new TRPCError({ code: trpcCodeOf(error), message: error.message, cause: error })
}

export const importSummarySchema = z.object({
	stageId: z.guid().meta({ description: 'To commit within 30 minutes, by the same person.' }),
	summary: z.object({
		format: z.string(),
		featureCount: z.number().int(),
		byGeometry: z.object({
			point: z.number().int(),
			line: z.number().int(),
			polygon: z.number().int(),
		}),
		validCount: z.number().int(),
		invalidCount: z.number().int(),
		attributes: z.array(z.string()),
		crs: z.object({ name: z.string(), epsg: z.number().int().nullable() }),
		extent: z
			.tuple([z.number(), z.number(), z.number(), z.number()])
			.nullable()
			.meta({ description: '[west, south, east, north] in WGS84; null without geometry.' }),
		inPerimeterCount: z.number().int().nullable(),
		layerNames: z.array(z.string()),
		asLinkedLayer: z.boolean().meta({
			description: 'true: the commit makes a linked layer, read-only, converted in the background.',
		}),
	}),
})

const commitInputSchema = z
	.object({
		id: z.guid(),
		stageId: z.guid(),
		layerId: z.guid().optional().meta({ description: 'Add the objects to this layer.' }),
		name: z
			.string()
			.trim()
			.min(1)
			.max(200)
			.optional()
			.meta({ description: 'Or create a layer with this name.' }),
		parentLayerId: z.guid().nullable().optional(),
		perimeterOnly: z
			.boolean()
			.default(false)
			.meta({ description: "Keep only the objects inside the Operation's perimeter." }),
	})
	.refine((value) => (value.layerId === undefined) !== (value.name === undefined), {
		message: 'Send either layerId or name.',
	})

const commitOutputSchema = z.object({
	result: z.discriminatedUnion('kind', [
		z.object({
			kind: z.literal('features'),
			layerId: z.guid(),
			created: z.number().int(),
			skipped: z.number().int().meta({ description: 'Objects left out: invalid geometry.' }),
		}),
		z.object({
			kind: z.literal('linked'),
			layerId: z.guid(),
			status: z.literal('running').meta({ description: 'Read the layer links to follow it.' }),
		}),
	]),
})

export const layerImportRoutes = {
	commitImport: applicationProcedure
		.meta(route('layers:write', COMMIT_PATH, 'Write a sent file into a layer.', 'layers', 'POST'))
		.input(commitInputSchema)
		.output(commitOutputSchema)
		.mutation(async ({ ctx, input }) => {
			const { id: operationId, layerId, name, parentLayerId } = input
			const userId = ctx.application.internal.session.user.id
			if (!(await mayWriteLayers(userId, operationId))) {
				throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin or Editor role required.' })
			}
			if (layerId) await requireLayerIn(operationId, layerId)
			if (parentLayerId) await requireLayerIn(operationId, parentLayerId)
			try {
				const result = await layerImportService.commit({
					stageId: input.stageId,
					operationId,
					userId,
					perimeterOnly: input.perimeterOnly,
					target: layerId ? { layerId } : { name: name ?? '', parentLayerId },
				})
				return { result }
			} catch (error) {
				throw asTrpcError(error)
			}
		}),
}

type RefusalStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 502 | 504

function refusal(c: Context, status: RefusalStatus, message: string, reason?: string) {
	const code = TRPC_CODE_BY_STATUS[status] ?? (status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN')
	return c.json({ code, message, ...(reason ? { reason } : {}) }, status)
}

// `POST /v1/operations/{id}/layer-imports`, multipart with a `file` field. The checks run
// before the body is read: an anonymous or unauthorised upload is never held in memory.
export async function uploadImport(c: Context): Promise<Response> {
	const application = await applicationOf(presentedToken(c.req.raw.headers))
	if (!application) return refusal(c, 401, 'A valid access token is required.')
	if (!application.permissions.includes('layers:write')) {
		return refusal(c, 403, 'Missing permission: layers:write.')
	}
	const operationId = z.guid().safeParse(c.req.param('id'))
	if (!operationId.success) return refusal(c, 400, 'id: Invalid GUID')
	const userId = application.internal.session.user.id
	if (!(await mayWriteLayers(userId, operationId.data))) {
		return refusal(c, 403, 'Admin or Editor role required.')
	}
	const form = await c.req.parseBody().catch(() => null)
	const file = form?.file
	if (!(file instanceof File)) {
		return refusal(c, 400, 'file: a multipart/form-data field is required.')
	}
	try {
		const staged = await layerImportService.summarizeUpload({
			operationId: operationId.data,
			userId,
			fileName: file.name,
			data: new Uint8Array(await file.arrayBuffer()),
		})
		return c.json(importSummarySchema.parse(staged))
	} catch (error) {
		if (!(error instanceof LayerImportError)) throw error
		return refusal(c, STATUS_BY_CODE[error.code] as RefusalStatus, error.message, error.code)
	}
}

const errorBody = {
	type: 'object',
	properties: { code: { type: 'string' }, message: { type: 'string' }, reason: { type: 'string' } },
	required: ['code', 'message'],
}
const ERRORS = {
	400: 'Invalid input data',
	401: 'Authorization not provided',
	403: 'Insufficient access',
	413: 'File too large',
	422: 'File unreadable',
	429: 'Too many calls',
}

// The upload route in the OpenAPI document, written by hand: trpc-to-openapi has no file.
type PathItem = NonNullable<OpenAPIObject['paths']>[string]

export function uploadImportOperation(): PathItem {
	const { $schema: _, ...summary } = z.toJSONSchema(importSummarySchema) as Record<string, unknown>
	return {
		post: {
			operationId: 'uploadImport',
			summary: 'Send a file to import, and read what it holds.',
			description: `Formats: ${LAYER_IMPORT_FILE_FORMATS.join(', ')} (a shapefile as a zip). At most ${MAX_DOWNLOAD_BYTES / 1024 / 1024} MB. Then commit the returned \`stageId\`.`,
			tags: ['layers'],
			security: [{ Authorization: ['layers:write'] }],
			parameters: [
				{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } },
			],
			requestBody: {
				required: true,
				content: {
					'multipart/form-data': {
						schema: {
							type: 'object',
							properties: { file: { type: 'string', format: 'binary' } },
							required: ['file'],
						},
					},
				},
			},
			responses: {
				'200': {
					description: 'Successful response',
					content: { 'application/json': { schema: summary } },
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

// The generated document, with the upload route that trpc-to-openapi cannot describe.
export const documentWithUpload: typeof generateOpenApiDocument = (router, options) => {
	const document = generateOpenApiDocument(router, options)
	document.paths = { ...document.paths, [UPLOAD_PATH]: uploadImportOperation() }
	return document
}
