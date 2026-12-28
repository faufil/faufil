import {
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

let dirty = false
function Editor() {
	const { dialog } = useDiscardGuard(dirty, 'Poste')
	return <>{dialog}</>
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

// Leaving the page with something typed in a side editor asks first.
describe('useDiscardGuard', () => {
	it('leaves at once when nothing is typed', async () => {
		dirty = false
		const router = await mountAt('/types-poi')
		await act(() => router.history.push('/zone'))
		expect(router.state.location.pathname).toBe('/zone')
	})

	it('stays until the loss is confirmed', async () => {
		dirty = true
		const router = await mountAt('/types-poi')
		act(() => void router.history.push('/zone'))
		fireEvent.click(await screen.findByText('workspace.parametres.types.discard.cancel'))
		await waitFor(() => expect(router.state.location.pathname).toBe('/types-poi'))

		act(() => void router.history.push('/zone'))
		fireEvent.click(await screen.findByText('workspace.parametres.types.discard.confirm'))
		await waitFor(() => expect(router.state.location.pathname).toBe('/zone'))
	})
})
