import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { WorkspaceSelectionActions } from './selection-bar-workspace'
import type { OperationWorkspaceValue } from './workspace-context'

const mock = vi.hoisted(() => ({
	data: {} as Record<string, unknown>,
	update: vi.fn(),
	unassign: vi.fn(),
	toast: vi.fn(),
}))

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) => ({ data: mock.data[options.key] }),
	useMutation: (options: { key: 'update' | 'unassign' }) => ({ mutateAsync: mock[options.key] }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => {
	const query = (key: string) => ({ queryOptions: () => ({ key }), queryKey: () => [key] })
	return {
		useTRPC: () => ({
			poiAssignment: {
				listActive: query('dispatches'),
				listRoutes: query('routes'),
				unassign: { mutationOptions: () => ({ key: 'unassign' }) },
			},
			position: { listCurrent: query('positions') },
			tour: { list: query('tours') },
			asset: { list: query('assets'), update: { mutationOptions: () => ({ key: 'update' }) } },
		}),
	}
})
vi.mock('sonner', () => ({ toast: mock.toast }))
vi.mock('./group-message-action', () => ({ useGroupMessage: () => ({ writableCount: 0 }) }))
vi.mock('./routing/distribution-dialog', () => ({
	DistributionDialog: ({ moyens }: { moyens: { name: string }[] }) => (
		<div data-testid="distribution-dialog">{moyens.map((moyen) => moyen.name).join(', ')}</div>
	),
}))

const ASSETS = [
	{ id: 'a1', name: 'Binôme A1', statusId: 's1', teamId: 't1', assetTypeId: null },
	{ id: 'a2', name: 'Binôme A2', statusId: 's1', teamId: 't1', assetTypeId: null },
	{ id: 'a3', name: 'Véhicule', statusId: 's1', teamId: null, assetTypeId: null },
]

function workspace(overrides: Partial<OperationWorkspaceValue> = {}) {
	return {
		operationId: 'op-1',
		operation: { status: 'ACTIVE' },
		assets: ASSETS,
		statuses: [
			{ id: 's1', label: 'Disponible', color: '#16a34a', code: 'available' },
			{ id: 's2', label: 'Hors service', color: '#b91c1c', code: 'out_of_service' },
		],
		teams: [{ id: 't1', name: 'Secteur A' }],
		assetTypes: [],
		poiTypes: [],
		canManageOps: true,
		isReadOnlyViewer: false,
		readOnly: false,
		showOnMap: vi.fn(),
		locatePoints: vi.fn(),
		...overrides,
	} as unknown as OperationWorkspaceValue
}

function renderActions(ws: OperationWorkspaceValue, selected = ['a1', 'a2']) {
	render(<WorkspaceSelectionActions ws={ws} selectedAssetIds={new Set(selected)} />)
}

beforeEach(() => {
	mock.data = {
		dispatches: [{ id: 'd1', assetId: 'a1' }],
		positions: [
			{ assetId: 'a1', lat: 45.8, lon: 4.9 },
			{ assetId: 'a2', lat: 45.81, lon: 4.95 },
		],
		tours: [],
	}
	mock.update.mockReset().mockResolvedValue({})
	mock.unassign.mockReset().mockResolvedValue({})
	mock.toast.mockReset()
})

// The grouped actions, wired to the existing mutations.
describe('WorkspaceSelectionActions', () => {
	it('cancels the destination of the Moyens that have one, and reports the others', async () => {
		const user = userEvent.setup()
		renderActions(workspace())
		expect(screen.getByTestId('selection-bar-recall').textContent).toContain('1')
		await user.click(screen.getByTestId('selection-bar-recall'))
		await waitFor(() => expect(mock.toast).toHaveBeenCalled())
		expect(mock.unassign).toHaveBeenCalledTimes(1)
		expect(mock.unassign).toHaveBeenCalledWith({ id: 'd1' })
		const [title, options] = mock.toast.mock.calls[0] ?? []
		expect(title).toBe('workspace.equipes.groupActions.done.recall')
		expect(options.description).toBe('workspace.equipes.groupActions.skipped.noDestination')
	})

	it('applies a status to every selected Moyen, one call each', async () => {
		const user = userEvent.setup()
		renderActions(workspace())
		await user.click(screen.getByTestId('selection-bar-status'))
		await user.click(screen.getByRole('menuitem', { name: 'Disponible' }))
		await waitFor(() => expect(mock.toast).toHaveBeenCalled())
		expect(mock.update.mock.calls).toEqual([
			[{ id: 'a1', statusId: 's1' }],
			[{ id: 'a2', statusId: 's1' }],
		])
	})

	it('reports a refused Moyen without blocking the others', async () => {
		const user = userEvent.setup()
		mock.update.mockImplementation(({ id }: { id: string }) =>
			id === 'a2' ? Promise.reject(new Error('boom')) : Promise.resolve({}),
		)
		renderActions(workspace())
		await user.click(screen.getByTestId('selection-bar-more'))
		screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.moveToTeam' }).focus()
		await user.keyboard('{ArrowRight}')
		await user.click(await screen.findByRole('menuitem', { name: 'Secteur A' }))
		await waitFor(() => expect(mock.toast).toHaveBeenCalled())
		expect(mock.update).toHaveBeenCalledTimes(2)
		const [title, options] = mock.toast.mock.calls[0] ?? []
		expect(title).toBe('workspace.equipes.groupActions.done.team')
		expect(options.description).toBe('workspace.equipes.groupActions.skipped.error')
	})

	it('asks before Hors service when a selected Moyen has a Tournée', async () => {
		const user = userEvent.setup()
		mock.data.tours = [{ assetId: 'a2', stops: [{ poiId: 'p1' }] }]
		renderActions(workspace())
		await user.click(screen.getByTestId('selection-bar-status'))
		await user.click(screen.getByRole('menuitem', { name: 'Hors service' }))
		expect(mock.update).not.toHaveBeenCalled()
		expect(screen.getByRole('alertdialog')).toBeDefined()
	})

	it('frames every selected Moyen with a position, and centres on a lone one', async () => {
		const user = userEvent.setup()
		const ws = workspace()
		renderActions(ws)
		await user.click(screen.getByTestId('selection-bar-frame'))
		expect(ws.locatePoints).toHaveBeenCalledWith([
			{ lat: 45.8, lon: 4.9 },
			{ lat: 45.81, lon: 4.95 },
		])
	})

	it('centres on the only selected Moyen like « Localiser »', async () => {
		const user = userEvent.setup()
		const ws = workspace()
		renderActions(ws, ['a2'])
		await user.click(screen.getByTestId('selection-bar-frame'))
		expect(ws.showOnMap).toHaveBeenCalledWith('a2', expect.objectContaining({ lat: 45.81 }))
	})

	it('opens « Nouveau routage » with the selected Moyens alone', async () => {
		const user = userEvent.setup()
		renderActions(workspace())
		await user.click(screen.getByTestId('selection-bar-more'))
		await user.click(
			screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.newRouting' }),
		)
		expect(screen.getByTestId('distribution-dialog').textContent).toBe('Binôme A1, Binôme A2')
	})

	it('offers neither « Déplacer » nor « Nouveau routage » to a Chef d’équipe', async () => {
		renderActions(workspace({ canManageOps: false }))
		await userEvent.setup().click(screen.getByTestId('selection-bar-more'))
		expect(screen.getAllByRole('menuitem')).toHaveLength(1) // « Message à chacun »
	})
})
