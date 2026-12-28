// What each `/v1` route declares, its permission and its OpenAPI entry.
import type { OpenApiMethod } from 'trpc-to-openapi'

import type { PublicApiMeta } from './trpc'

// Dates become ISO strings, as they will on the wire, before the public schema parses them.
export function asJson<T>(value: unknown): T {
	return JSON.parse(JSON.stringify(value)) as T
}

export function route(
	permission: PublicApiMeta['permission'],
	path: `/${string}`,
	summary: string,
	tag: string,
	method: OpenApiMethod = 'GET',
): PublicApiMeta {
	const errorResponses = method === 'GET' ? [401, 403, 429] : [400, 401, 403, 404, 429]
	return {
		permission,
		openapi: { method, path, summary, tags: [tag], protect: true, errorResponses },
	}
}
