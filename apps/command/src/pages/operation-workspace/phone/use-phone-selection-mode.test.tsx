import {
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { assetSheetSearchSchema } from '../asset-sheet/asset-sheet-search'
import type { WorkspaceLayout } from './phone-layout'
import { useMoyenTouch, usePhoneSelectionMode } from './use-phone-selection-mode'

const ASSET = '5f0c9a52-8d3e-4b7a-9c61-2a4e8f1d3b70' // `?asset=` takes a uuid

// The phone's selection mode lives in the address: back leaves it,
// leaving it empties the selection, and a Moyen touched on the map opens its sheet unless
// the mode is on.

function Probe({
	layout,
	clearSelection,
	toggleSelection,
}: {
	layout: WorkspaceLayout
	clearSelection: () => void
	toggleSelection: (assetId: string) => void
}) {
	const mode = usePhoneSelectionMode({ operationId: 'op-1', layout, clearSelection })
	const touch = useMoyenTouch({
		operationId: 'op-1',
		layout,
		selecting: mode.selecting,
		toggleSelection,
	})
	return (
		<>
			<p>{mode.selecting ? 'selecting' : 'browsing'}</p>
			<button type="button" onClick={mode.start}>
				start
			</button>
			<button type="button" onClick={mode.finish}>
				finish
			</button>
			<button type="button" onClick={() => touch(ASSET)}>
				touch
			</button>
		</>
	)
}

function renderProbe(layout: WorkspaceLayout = 'phone') {
	const clearSelection = vi.fn()
	const toggleSelection = vi.fn()
	const root = createRootRoute({ component: Outlet })
	const page = (path: string) =>
		createRoute({
			getParentRoute: () => root,
			path,
			validateSearch: assetSheetSearchSchema,
			component: () => (
				<Probe layout={layout} clearSelection={clearSelection} toggleSelection={toggleSelection} />
			),
		})
	const router = createRouter({
		routeTree: root.addChildren([
			page('/operations/$operationId/equipes'),
			page('/operations/$operationId/poi'),
		]),
		history: createMemoryHistory({ initialEntries: ['/operations/op-1/equipes'] }),
	})
	render(<RouterProvider router={router} />)
	return { router, clearSelection, toggleSelection }
}

describe('phone selection mode', () => {
	it('leaves on « back » without leaving the Operation, and empties the selection', async () => {
		const { router, clearSelection } = renderProbe()
		fireEvent.click(await screen.findByText('start'))
		await screen.findByText('selecting')
		expect(router.state.location.search).toMatchObject({ select: true })

		act(() => router.history.back())
		await screen.findByText('browsing')
		expect(router.state.location.pathname).toBe('/operations/op-1/equipes')
		expect(clearSelection).toHaveBeenCalledOnce()
	})

	it('empties the selection on « Terminer » too', async () => {
		const { clearSelection } = renderProbe()
		fireEvent.click(await screen.findByText('start'))
		await screen.findByText('selecting')
		fireEvent.click(screen.getByText('finish'))
		await screen.findByText('browsing')
		expect(clearSelection).toHaveBeenCalledOnce()
	})

	it('opens the sheet of a Moyen touched outside the mode, and selects nothing', async () => {
		const { router, toggleSelection } = renderProbe()
		fireEvent.click(await screen.findByText('touch'))
		await vi.waitFor(() => expect(router.state.location.search).toMatchObject({ asset: ASSET }))
		expect(toggleSelection).not.toHaveBeenCalled()
	})

	it('ticks a Moyen touched while selecting', async () => {
		const { router, toggleSelection } = renderProbe()
		fireEvent.click(await screen.findByText('start'))
		await screen.findByText('selecting')
		fireEvent.click(screen.getByText('touch'))
		expect(toggleSelection).toHaveBeenCalledWith(ASSET)
		expect(router.state.location.search).not.toHaveProperty('asset')
	})

	it('keeps the desktop selection by click', async () => {
		const { toggleSelection } = renderProbe('desktop')
		fireEvent.click(await screen.findByText('touch'))
		expect(toggleSelection).toHaveBeenCalledWith(ASSET)
	})
})
