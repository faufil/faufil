import { DndContext } from '@dnd-kit/core'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ALARM_CARD_CLASS } from '../asset-row-chips'
import { AssetRowItem, type AssetRowItemProps } from '../asset-row-item'
import type { AssetRow, TeamRow } from '../dialogs'
import { PhoneAssetRow } from './phone-asset-row'
import { PhoneEquipesList, type PhoneEquipesListProps } from './phone-equipes-list'

// Pilotage on a phone: a touch opens the sheet, « Sélectionner » ticks,
// and edit mode changes a Team or a crew with buttons, never by dragging.

beforeEach(() => {
	// Below 768 px: `(min-width: 768px)` does not match (use-compact-layout.ts).
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: query !== '(min-width: 768px)',
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	}))
})
afterEach(() => vi.unstubAllGlobals())

const STATUS = { id: 'status-1', code: 'available', label: 'Disponible', color: '#16a34a' }

function rowProps(overrides: {
	row?: Partial<AssetRow>
	selected?: boolean
	editMode?: boolean
	handlers?: Partial<AssetRowItemProps['handlers']>
	alarm?: AssetRowItemProps['asset']['alarm']
	unreadMessages?: number
}): AssetRowItemProps {
	return {
		asset: {
			row: {
				id: 'asset-1',
				name: 'Guet Justin',
				temporary: false,
				statusId: STATUS.id,
				assetTypeId: null,
				teamId: 'team-1',
				...overrides.row,
			} as AssetRow,
			statuses: [STATUS] as AssetRowItemProps['asset']['statuses'],
			assetTypes: [],
			crew: [],
			presenceByUser: new Map(),
			position: undefined,
			dispatchProgress: null,
			alarm: overrides.alarm,
			unreadMessages: overrides.unreadMessages,
		},
		presentation: {
			selected: overrides.selected ?? false,
			editMode: overrides.editMode ?? false,
			canManage: true,
			isReadOnlyViewer: false,
			expanded: false,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: null,
			onOpenSheet: vi.fn(),
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: null,
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: null,
			...overrides.handlers,
		},
	}
}

describe('PhoneAssetRow', () => {
	it('opens the sheet on a touch outside the selection mode, and selects nothing', () => {
		const props = rowProps({})
		render(<PhoneAssetRow {...props} selecting={false} />)
		fireEvent.click(screen.getByRole('button', { name: 'Guet Justin' }))
		expect(props.handlers.onOpenSheet).toHaveBeenCalledOnce()
		expect(props.handlers.onToggleSelect).not.toHaveBeenCalled()
		expect(screen.queryByRole('checkbox')).toBeNull()
	})

	it('ticks the Moyen while selecting, without opening its sheet', () => {
		const props = rowProps({ selected: true })
		render(<PhoneAssetRow {...props} selecting />)
		const line = screen.getByRole('button', { name: 'Guet Justin' })
		expect(line.getAttribute('aria-pressed')).toBe('true')
		fireEvent.click(line)
		expect(props.handlers.onToggleSelect).toHaveBeenCalledOnce()
		expect(props.handlers.onOpenSheet).not.toHaveBeenCalled()
	})

	it('shows the status, then the unread count of its fil', () => {
		render(<PhoneAssetRow {...rowProps({ unreadMessages: 3 })} selecting={false} />)
		expect(screen.getByText('Disponible')).toBeTruthy()
		expect(screen.getByTestId('phone-asset-row-unread').textContent).toBe('3')
	})

	it('keeps the red pill and the tinted line of a Moyen in Alerte', () => {
		const alarm = { cause: 'sos' as const, openedAt: new Date(Date.now() - 60_000) }
		render(<PhoneAssetRow {...rowProps({ alarm })} selecting={false} />)
		const line = screen.getByTestId('phone-asset-row')
		for (const name of ALARM_CARD_CLASS.split(' ')) expect(line.classList).toContain(name)
		expect(within(line).getByTestId('moyen-alarm')).toBeTruthy()
	})
})

const team = (id: string, name: string) => ({ id, name, organizationId: 'org-1' }) as TeamRow
const asset = (id: string, name: string, teamId: string | null) =>
	({ id, name, teamId, statusId: STATUS.id }) as AssetRow

function renderList(overrides: Partial<PhoneEquipesListProps> = {}) {
	const assets = [asset('a1', 'Guet Justin', 't1'), asset('a2', 'Guet Pas de Bret', 't1')]
	const props: PhoneEquipesListProps = {
		selecting: false,
		onStartSelecting: vi.fn(),
		onFinishSelecting: vi.fn(),
		filter: {
			chips: [{ id: STATUS.id, label: 'Disponibles', color: STATUS.color, count: 2 }],
			activeStatusIds: new Set(),
			query: '',
			onToggleStatus: vi.fn(),
			onQueryChange: vi.fn(),
			searchOpen: false,
			onToggleSearch: vi.fn(),
			hiddenCount: 0,
			onShowAll: vi.fn(),
		},
		addPeople: { open: false, onOpen: vi.fn() },
		onEdit: vi.fn(),
		teams: [team('t1', 'Guets')],
		assetsByTeam: new Map([['t1', assets]]),
		unassignedAssets: [],
		assets,
		statuses: [STATUS] as PhoneEquipesListProps['statuses'],
		selectedAssetIds: new Set(),
		onToggleSelect: vi.fn(),
		renderAssetRow: (row) => <p key={row.id}>{row.name}</p>,
		empty: null,
		...overrides,
	}
	render(<PhoneEquipesList {...props} />)
	return props
}

describe('PhoneEquipesList', () => {
	it('enters the selection mode from « Sélectionner »', () => {
		const props = renderList()
		fireEvent.click(screen.getByRole('button', { name: 'workspace.phone.select' }))
		expect(props.onStartSelecting).toHaveBeenCalledOnce()
		expect(screen.queryByRole('checkbox')).toBeNull()
	})

	it('offers « Terminer » and one box per Team while selecting', () => {
		const props = renderList({ selecting: true, selectedAssetIds: new Set(['a1']) })
		expect(screen.queryByRole('button', { name: 'workspace.phone.panelMenu' })).toBeNull()
		const box = screen.getByRole('checkbox', { name: 'workspace.equipes.selectAllInTeam' })
		// One of two ticked: the box ticks the other one.
		fireEvent.click(box)
		expect(props.onToggleSelect).toHaveBeenCalledWith('a2')
		fireEvent.click(screen.getByRole('button', { name: 'workspace.equipes.endEditMode' }))
		expect(props.onFinishSelecting).toHaveBeenCalledOnce()
	})

	it('filters by a status pill', () => {
		const props = renderList()
		fireEvent.click(screen.getByRole('button', { name: /Disponibles/ }))
		expect(props.filter.onToggleStatus).toHaveBeenCalledWith(STATUS.id)
	})

	it('puts Filtres, Ajouter des personnes and Modifier in « ⋯ »', async () => {
		const user = userEvent.setup()
		const props = renderList()
		await user.click(screen.getByRole('button', { name: 'workspace.phone.panelMenu' }))
		const items = screen.getAllByRole('menuitem').map((item) => item.textContent)
		expect(items).toEqual(['workspace.equipes.filters', 'workspace.addPeople.title', 'common.edit'])
		await user.click(screen.getByRole('menuitem', { name: 'common.edit' }))
		expect(props.onEdit).toHaveBeenCalledOnce()
	})
})

describe('edit mode on a phone', () => {
	function renderCard(handlers: Partial<AssetRowItemProps['handlers']>) {
		const props = rowProps({ editMode: true, handlers })
		render(
			<DndContext>
				<AssetRowItem {...props} />
			</DndContext>,
		)
		return props
	}

	it('changes the Team of a Moyen from a menu, without dragging', async () => {
		const user = userEvent.setup()
		const onMove = vi.fn()
		renderCard({
			moveToTeam: { teams: [team('team-1', 'Guets'), team('team-2', 'Patrouilles')], onMove },
		})
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.moveToTeamOf' }))
		// Its own Team is the one it cannot be moved to.
		expect(screen.getByRole('menuitem', { name: 'Guets' }).getAttribute('aria-disabled')).toBe(
			'true',
		)
		await user.click(screen.getByRole('menuitem', { name: 'Patrouilles' }))
		expect(onMove).toHaveBeenCalledWith('team-2')
	})

	it('assigns a person to a Moyen from a button, without dragging', async () => {
		const user = userEvent.setup()
		const onPick = vi.fn()
		renderCard({
			assignPerson: {
				sections: () => [
					{ key: 'free', title: null, options: [{ value: 'user-1', label: 'Élodie Faure' }] },
				],
				onPick,
			},
		})
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.assignPersonTo' }))
		await user.click(await screen.findByText('Élodie Faure'))
		expect(onPick).toHaveBeenCalledWith('user-1')
	})
})
