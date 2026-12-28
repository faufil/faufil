import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import { LEGACY_PARAMETRES_SECTIONS, parametresRoutes } from './parametres-routes'

async function visit(path: string) {
	const root = createRootRoute()
	const parametres = createRoute({
		getParentRoute: () => root,
		path: '/operations/$operationId/parametres',
	})
	const router = createRouter({
		routeTree: root.addChildren([parametres.addChildren(parametresRoutes(parametres))]),
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	await router.load()
	return router.state.location
}

describe('legacy settings addresses', () => {
	it.each([
		['informations', 'general'],
		['reglages', 'autorisations'],
		['equipes', 'moyens'],
		['membres', 'participants'],
		['modeles', 'types-moyens'],
	])('redirects %s to %s, keeping the camera', async (from, to) => {
		const location = await visit(`/operations/op-1/parametres/${from}?zoom=12`)
		expect(location.pathname).toBe(`/operations/op-1/parametres/${to}`)
		expect(location.search).toEqual({ zoom: 12 })
	})

	it('lands the bare address on the overview', async () => {
		const location = await visit('/operations/op-1/parametres')
		expect(location.pathname).toBe('/operations/op-1/parametres/vue-ensemble')
	})

	it('covers every old address', () => {
		expect(Object.keys(LEGACY_PARAMETRES_SECTIONS)).toHaveLength(5)
	})
})
