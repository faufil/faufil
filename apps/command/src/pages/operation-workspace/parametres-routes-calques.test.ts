import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import { parametresRoutes } from './parametres-routes'

// Calques and Imports left the settings: their old addresses land on the
// Calques tab, keeping the camera.

async function visit(path: string) {
	const root = createRootRoute()
	const parametres = createRoute({
		getParentRoute: () => root,
		path: '/operations/$operationId/parametres',
	})
	const calques = createRoute({
		getParentRoute: () => root,
		path: '/operations/$operationId/calques',
	})
	const router = createRouter({
		routeTree: root.addChildren([parametres.addChildren(parametresRoutes(parametres)), calques]),
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	await router.load()
	return router.state.location
}

describe('Calques and Imports left the settings', () => {
	it.each(['calques', 'imports'])('redirects %s to the Calques tab', async (from) => {
		const location = await visit(`/operations/op-1/parametres/${from}?zoom=12`)
		expect(location.pathname).toBe('/operations/op-1/calques')
		expect(location.search).toEqual({ zoom: 12 })
	})
})
