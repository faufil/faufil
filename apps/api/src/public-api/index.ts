// `/v1`, the public API, for the Applications a person authorizes, and `/v1/readings`.
// Authenticated by `Authorization: Bearer <Application access token>` only (a Connector key
// for `/readings`): a cookie, an instance key or a session token opens nothing here, and an
// Application token opens nothing anywhere else. Errors are `{ code, message }`, no stack.
import { hashApplicationToken } from '@faufil/db'
import { createRateLimiter } from '@faufil/shared'
import { Hono } from 'hono'
import type { MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { createOpenApiFetchHandler } from 'trpc-to-openapi'

import { MAX_UPLOAD_BYTES } from '../layer-import/routes'
import { trpcOnError } from '../monitoring'
import { countTrpcServerError, isTrpcServerFault } from '../navis-metrics-collector'
import { applicationOf, presentedToken } from './caller'
import { publicApiDocument } from './document'
import { importReason, uploadImport } from './layer-imports'
import { READINGS_PATH, readingsBodyLimit, sendReadings } from './readings'
import { publicRouter } from './router'

export const PUBLIC_API_CALLS_PER_MINUTE = 120
const limiter = createRateLimiter({ windowMs: 60_000, max: PUBLIC_API_CALLS_PER_MINUTE })

const rateLimit: MiddlewareHandler = async (c, next) => {
	const token = presentedToken(c.req.raw.headers)
	if (!token) return next()
	const key = hashApplicationToken(token)
	if (limiter(key)) return next()
	const retryAfter = String(Math.ceil(limiter.retryAfterMs(key) / 1000))
	return c.json({ code: 'TOO_MANY_REQUESTS', message: 'Too many calls with this token.' }, 429, {
		'retry-after': retryAfter,
	})
}

function errorMessage(
	code: string,
	message: string,
	issues?: { path: PropertyKey[]; message: string }[],
) {
	if (code === 'INTERNAL_SERVER_ERROR') return 'Internal error.'
	if (issues?.length)
		return issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`).join('; ')
	return message
}

let document: ReturnType<typeof publicApiDocument> | undefined

export const publicApi = new Hono()

publicApi.get('/openapi.json', (c) => {
	document ??= publicApiDocument()
	return c.json(document)
})

// Before the 120 calls a minute per Application token: it has its own, per Connector key.
publicApi.post(READINGS_PATH, readingsBodyLimit, sendReadings)
publicApi.use('*', rateLimit)

// A file, multipart, so outside tRPC. `bodyLimit` counts a body without Content-Length.
publicApi.post(
	'/operations/:id/layer-imports',
	bodyLimit({
		maxSize: MAX_UPLOAD_BYTES,
		onError: (c) =>
			c.json(
				{ code: 'PAYLOAD_TOO_LARGE', message: 'The file is too large.', reason: 'too-large' },
				413,
			),
	}),
	uploadImport,
)

publicApi.all('*', (c) =>
	createOpenApiFetchHandler({
		endpoint: '/v1',
		router: publicRouter,
		req: c.req.raw,
		createContext: async ({ req }) => ({
			application: await applicationOf(presentedToken(req.headers)),
		}),
		formatErrorBody: ({ body, error }) => {
			const reason = importReason(error)
			return {
				code: error.code,
				message: errorMessage(error.code, error.message, body.issues),
				...(reason ? { reason } : {}),
			}
		},
		onError: ({ error }) => {
			if (isTrpcServerFault(error.code)) countTrpcServerError()
			trpcOnError({ error })
		},
	}),
)

// `/v1` is called with a bearer token, never a cookie, so any site
// may call it but none with credentials. The rest of the API keeps the web origins' list.
export function apiCors(webOrigins: readonly string[]): MiddlewareHandler {
	const web = cors({
		origin: (origin) => (webOrigins.includes(origin) ? origin : undefined),
		credentials: true,
	})
	const open = cors({ origin: '*', allowHeaders: ['Authorization', 'Content-Type'] })
	return (c, next) => (c.req.path === '/v1' || c.req.path.startsWith('/v1/') ? open : web)(c, next)
}
