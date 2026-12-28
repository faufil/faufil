import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import { cameraSearchSchema } from './camera-search-schema'

// A minimal mirror of router.tsx's `/operations/$operationId` route,
// same reasoning as camera-search-navigate.test.ts for not importing the real
// router (pulls in every page component). Exercises `router.matchRoutes`
// directly (rather than `buildLocation`, which resolves an *outgoing*
// destination) since that's the entry point that runs `validateSearch`
// against an *incoming* URL — the one that used to fail permanently.
function buildOperationRouteTree() {
	const rootRoute = createRootRoute()
	const operationDetailRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: '/operations/$operationId',
		validateSearch: cameraSearchSchema,
	})
	const routeTree = rootRoute.addChildren([operationDetailRoute])

	return createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: ['/operations/op-1'] }),
	})
}

type CameraSearch = { lat?: number; lon?: number; zoom?: number }

function matchOperationDetail(search: Record<string, unknown>) {
	const router = buildOperationRouteTree()
	// `matchRoutes`'s return type resolves against the app's globally
	// registered router (declared once in router.tsx), not this file's
	// standalone one — hence the cast to the shape `cameraSearchSchema`
	// actually produces.
	const [, match] = router.matchRoutes('/operations/op-1', search) as [
		unknown,
		{ search: CameraSearch; searchError: unknown },
	]
	return match
}

describe('cameraSearchSchema', () => {
	it('renders the workspace instead of failing the route when lat is non-numeric', () => {
		const match = matchOperationDetail({ lat: 'abc', lon: 2, zoom: 10 })
		expect(match.searchError).toBeUndefined()
	})

	it('drops a non-numeric lat in favour of the default framing', () => {
		const match = matchOperationDetail({ lat: 'abc', lon: 2, zoom: 10 })
		expect(match.search.lat).toBeUndefined()
	})

	it('drops out-of-domain coordinates instead of propagating them to the map', () => {
		const match = matchOperationDetail({ lat: 91, lon: 181, zoom: 999 })
		expect(match.searchError).toBeUndefined()
		expect(match.search.lat).toBeUndefined()
		expect(match.search.lon).toBeUndefined()
		expect(match.search.zoom).toBeUndefined()
	})

	it('drops a negative zoom the same way', () => {
		const match = matchOperationDetail({ zoom: -5 })
		expect(match.search.zoom).toBeUndefined()
	})

	it('keeps a valid, in-domain camera position', () => {
		const match = matchOperationDetail({ lat: 48.85, lon: 2.35, zoom: 12 })
		expect(match.searchError).toBeUndefined()
		expect(match.search).toMatchObject({ lat: 48.85, lon: 2.35, zoom: 12 })
	})
})
