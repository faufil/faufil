import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { renderPublicApiDocument } from './document'
import { publicRouter } from './router'

// The CI guards of the public API's description.
describe('apps/api/openapi.json', () => {
	it('is the document the router describes', () => {
		const committed = readFileSync(new URL('../../openapi.json', import.meta.url), 'utf8')
		expect(committed, 'stale: run `pnpm --filter @faufil/api docs:openapi` and commit').toBe(
			renderPublicApiDocument(),
		)
	})
})

type RouteDef = { _def: { meta?: { permission?: unknown; openapi?: { path?: string } } } }

describe('/v1 routes', () => {
	const routes = Object.entries(
		(publicRouter as unknown as { _def: { procedures: Record<string, RouteDef> } })._def.procedures,
	)

	it('each declares a permission, `/me` aside', () => {
		const undeclared = routes
			.filter(([, route]) => route._def.meta?.permission === undefined)
			.map(([name]) => name)
		expect(undeclared).toEqual([])
		const open = routes.filter(([, route]) => route._def.meta?.permission === null)
		expect(open.map(([, route]) => route._def.meta?.openapi?.path)).toEqual(['/me'])
	})
})
