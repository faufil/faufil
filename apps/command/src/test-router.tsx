import {
	type AnyRouter,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRouter,
} from '@tanstack/react-router'
import { type RenderResult, act, render } from '@testing-library/react'
import type { ReactNode } from 'react'

// Renders `ui` inside a real router at `path`, so a `<Link>` gets its `href` and a
// click goes through the router. Tests only.
export async function renderWithRouter(
	ui: ReactNode,
	path = '/',
): Promise<RenderResult & { router: AnyRouter }> {
	const rootRoute = createRootRoute({ component: () => ui })
	const router = createRouter({
		routeTree: rootRoute,
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	const result = render(<RouterProvider router={router} />)
	await act(() => router.load())
	return { ...result, router }
}
