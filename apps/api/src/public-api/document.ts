// The OpenAPI description of `/v1`, served at `/v1/openapi.json` and
// written to `apps/api/openapi.json` by `scripts/generate-openapi.ts`. The same document in
// both places: the server URL is relative, so it does not depend on the instance.
import { documentWithPermissions } from './document-permissions'
import { publicRouter } from './router'

export function publicApiDocument() {
	return documentWithPermissions(publicRouter, {
		title: 'Faufil API',
		description:
			'Read and write the data of the Operations a person belongs to, with the permissions they accepted. Authenticate with `Authorization: Bearer <access token>`.',
		version: '1',
		baseUrl: '/v1',
		securitySchemes: { Authorization: { type: 'http', scheme: 'bearer' } },
	})
}

export function renderPublicApiDocument(): string {
	return `${JSON.stringify(publicApiDocument(), null, '\t')}\n`
}
