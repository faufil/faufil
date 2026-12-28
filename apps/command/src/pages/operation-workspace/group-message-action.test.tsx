import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { WorkspaceSelectionActions } from './selection-bar-workspace'
import type { OperationWorkspaceValue } from './workspace-context'

const mock = vi.hoisted(() => ({
	data: {} as Record<string, unknown>,
	update: vi.fn(),
	unassign: vi.fn(),
	send: vi.fn(),
	toast: vi.fn(),
}))

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) => ({ data: mock.data[options.key] }),
	useMutation: (options: { key: 'update' | 'unassign' | 'send' }) => ({
		mutateAsync: mock[options.key],
	}),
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
			message: { pathKey: () => ['message'], send: { mutationOptions: () => ({ key: 'send' }) } },
		}),
	}
})
vi.mock('sonner', () => ({ toast: mock.toast }))

const ASSETS = [
	{
		id: 'a1',
		name: 'Binôme A1',
		statusId: 's1',
		teamId: 't1',
		assetTypeId: null,
		organizationId: 'o1',
	},
	{
		id: 'a2',
		name: 'Binôme A2',
		statusId: 's1',
		teamId: 't1',
		assetTypeId: null,
		organizationId: 'o1',
	},
	{
		id: 'a3',
		name: 'Véhicule',
		statusId: 's1',
		teamId: null,
		assetTypeId: null,
		organizationId: 'o2',
	},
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
		myMessageIdentity: identity('ADMIN'),
		...overrides,
	} as unknown as OperationWorkspaceValue
}

function identity(role: 'ADMIN' | 'EDITOR' | 'MEMBER') {
	return { role, organizationId: 'o1', teamId: null, assetId: null, hasActiveAssignment: false }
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
	mock.send.mockReset().mockResolvedValue({})
	mock.toast.mockReset()
})

// « Message à chacun »: one `message.send` per Moyen, thread by thread.
describe('Message à chacun', () => {
	async function writeToEach(text: string, { urgent = false } = {}) {
		const user = userEvent.setup()
		await user.click(screen.getByTestId('selection-bar-more'))
		await user.click(
			screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.message' }),
		)
		await user.type(screen.getByRole('textbox'), text)
		if (urgent) await user.click(screen.getByRole('button', { name: 'workspace.messages.urgent' }))
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.groupMessage.send' }))
		await waitFor(() => expect(mock.toast).toHaveBeenCalled())
	}
	const sentTo = () =>
		mock.send.mock.calls.map(([input]) => [input.targetType, input.targetAssetId, input.text])

	it('sends the same text to three Moyens, one message in each thread', async () => {
		renderActions(workspace(), ['a1', 'a2', 'a3'])
		await writeToEach('Point de situation à 14 h')
		expect(sentTo()).toEqual([
			['asset', 'a1', 'Point de situation à 14 h'],
			['asset', 'a2', 'Point de situation à 14 h'],
			['asset', 'a3', 'Point de situation à 14 h'],
		])
		const ids = new Set(mock.send.mock.calls.map(([input]) => input.id))
		expect(ids.size).toBe(3)
		expect(mock.send.mock.calls.every(([input]) => input.urgent === false)).toBe(true)
		const [title, options] = mock.toast.mock.calls[0] ?? []
		expect(title).toBe('workspace.equipes.groupActions.done.message')
		expect(options.description).toBeUndefined()
	})

	it('lets an Éditeur write only to the Moyens of their Organisation', async () => {
		renderActions(workspace({ myMessageIdentity: identity('EDITOR') } as never), ['a1', 'a3'])
		const user = userEvent.setup()
		await user.click(screen.getByTestId('selection-bar-more'))
		await user.click(
			screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.message' }),
		)
		const list = screen.getByTestId('group-message-recipients')
		expect(list.textContent).toBe('Binôme A1Véhiculeworkspace.equipes.groupMessage.notWritable')
		await user.type(screen.getByRole('textbox'), 'Relève')
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.groupMessage.send' }))
		await waitFor(() => expect(mock.toast).toHaveBeenCalled())
		expect(sentTo()).toEqual([['asset', 'a1', 'Relève']])
		const [, options] = mock.toast.mock.calls[0] ?? []
		expect(options.description).toBe('workspace.equipes.groupActions.skippedMessage.notWritable')
	})

	it('greys the entry when no selected thread is writable', async () => {
		const user = userEvent.setup()
		renderActions(workspace({ myMessageIdentity: identity('EDITOR') } as never), ['a3'])
		await user.click(screen.getByTestId('selection-bar-more'))
		const item = screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.message' })
		expect(item.getAttribute('aria-disabled')).toBe('true')
	})

	it('sends every message urgent when « Urgent » is on', async () => {
		renderActions(workspace())
		await writeToEach('Évacuez le secteur', { urgent: true })
		expect(mock.send).toHaveBeenCalledTimes(2)
		expect(mock.send.mock.calls.every(([input]) => input.urgent === true)).toBe(true)
	})

	it('reports the messages that failed, and still sends the others', async () => {
		mock.send.mockImplementation(({ targetAssetId }: { targetAssetId: string }) =>
			targetAssetId === 'a2' ? Promise.reject(new Error('network')) : Promise.resolve({}),
		)
		renderActions(workspace(), ['a1', 'a2', 'a3'])
		await writeToEach('Retour au PC')
		expect(mock.send).toHaveBeenCalledTimes(3)
		const [title, options] = mock.toast.mock.calls[0] ?? []
		expect(title).toBe('workspace.equipes.groupActions.done.message')
		expect(options.description).toBe('workspace.equipes.groupActions.skippedMessage.error')
	})
})
