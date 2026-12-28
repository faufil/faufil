import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import { cameraSearchSchema } from '@/lib/camera-search-schema'

// router-level regression guard for `handleMapViewStateChange`'s
// navigate call. Mirrors the slice of router.tsx's operation-detail route
// tree relevant to this bug (not the whole app router, which pulls in every
// page component and both API clients): the map-tab layout and two of its
// tabs. `router.buildLocation` resolves the same destination `navigate()`
// would compute, without needing a DOM/loader pipeline to drive an actual
// navigation.
//
// The bug: `navigate({ from: '/operations/$operationId', search, replace: true })`
// with no `to` resolved the parent detail route *itself* as the destination
// (TanStack Router falls back to `from` when `to` is absent) — which then hit
// `operationDetailIndexRoute`'s redirect to Équipes, regardless of which tab
// was active. The fix drops that `from` and passes `to: '.'` instead, so the
// destination stays whichever tab route is currently matched — asserted here
// from both a tab with a left panel (Équipes) and the one without (Remontée
// dans le temps, the tab where every camera move triggers this call on entry).
function buildOperationRouteTree(initialPath: string) {
	const rootRoute = createRootRoute()

	const operationDetailRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: '/operations/$operationId',
		validateSearch: cameraSearchSchema,
	})

	const operationMapLayoutRoute = createRoute({
		getParentRoute: () => operationDetailRoute,
		id: 'operation-map-layout',
	})

	const operationEquipesRoute = createRoute({
		getParentRoute: () => operationMapLayoutRoute,
		path: 'equipes',
	})

	const operationTimeTravelRoute = createRoute({
		getParentRoute: () => operationMapLayoutRoute,
		path: 'timeTravel',
	})

	const routeTree = rootRoute.addChildren([
		operationDetailRoute.addChildren([
			operationMapLayoutRoute.addChildren([operationEquipesRoute, operationTimeTravelRoute]),
		]),
	])

	return createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: [initialPath] }),
	})
}

describe('camera-position navigate() must stay on the active operation tab', () => {
	it('stays on Remontée dans le temps when that is the active tab', () => {
		const router = buildOperationRouteTree('/operations/op-1/timeTravel')
		const location = router.buildLocation({
			to: '.',
			search: (prev) => ({ ...prev, lat: 1, lon: 2, zoom: 3 }),
		})
		expect(location.pathname).toBe('/operations/op-1/timeTravel')
	})

	it('stays on Équipes when that is the active tab', () => {
		const router = buildOperationRouteTree('/operations/op-1/equipes')
		const location = router.buildLocation({
			to: '.',
			search: (prev) => ({ ...prev, lat: 1, lon: 2, zoom: 3 }),
		})
		expect(location.pathname).toBe('/operations/op-1/equipes')
	})
})
