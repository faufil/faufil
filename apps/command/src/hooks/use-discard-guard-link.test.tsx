import {
	Link,
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const { useDiscardGuard } = await import('./use-discard-guard')

function Editor() {
	const { dialog } = useDiscardGuard(true, 'Poste')
	return (
		<>
			{/* A route of this test's own tree, unknown to the app's typed routes. */}
			<Link to={'/zone' as never}>Zone</Link>
			{dialog}
		</>
	)
}

async function mountAt(path: string) {
	const rootRoute = createRootRoute({ component: Outlet })
	const router = createRouter({
		routeTree: rootRoute.addChildren([
			createRoute({ getParentRoute: () => rootRoute, path: '/types-poi', component: Editor }),
			createRoute({ getParentRoute: () => rootRoute, path: '/zone', component: () => null }),
		]),
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	render(<RouterProvider router={router} />)
	await act(() => router.load())
	return router
}

// The rail and the menus are links now: a plain click on one, with something typed in
// a side editor, still asks first.
describe('useDiscardGuard and a link', () => {
	it('asks first on a plain click', async () => {
		const router = await mountAt('/types-poi')
		fireEvent.click(screen.getByRole('link', { name: 'Zone' }))
		fireEvent.click(await screen.findByText('workspace.parametres.types.discard.cancel'))
		await waitFor(() => expect(router.state.location.pathname).toBe('/types-poi'))

		fireEvent.click(screen.getByRole('link', { name: 'Zone' }))
		fireEvent.click(await screen.findByText('workspace.parametres.types.discard.confirm'))
		await waitFor(() => expect(router.state.location.pathname).toBe('/zone'))
	})
})
