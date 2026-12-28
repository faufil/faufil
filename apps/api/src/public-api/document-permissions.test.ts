import { describe, expect, it } from 'vitest'

import { renderPublicApiDocument } from './document'

type Document = {
	paths: Record<string, Record<string, { security: { Authorization: string[] }[] }>>
}

// The developer reference shows each route's permission from the document.
describe('/v1 permissions in the OpenAPI document', () => {
	const document = JSON.parse(renderPublicApiDocument()) as Document
	const scopes = Object.fromEntries(
		Object.entries(document.paths).flatMap(([path, item]) =>
			Object.entries(item).map(([method, operation]) => [
				`${method.toUpperCase()} ${path}`,
				operation.security.flatMap((requirement) => requirement.Authorization),
			]),
		),
	)

	it('each route names one, `/me` aside', () => {
		const without = Object.entries(scopes).filter(([, names]) => names.length !== 1)
		expect(without.map(([route]) => route)).toEqual(['GET /me'])
	})

	it('names the route’s own, the upload route too', () => {
		expect(scopes['GET /operations/{id}/positions']).toEqual(['positions:read'])
		expect(scopes['PATCH /operations/{id}/layers/{layerId}']).toEqual(['layers:write'])
		expect(scopes['POST /operations/{id}/layer-imports']).toEqual(['layers:write'])
	})
})
