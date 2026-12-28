import { DndContext } from '@dnd-kit/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AssetRowItem, type AssetRowItemProps } from './asset-row-item'
import { BASE_ASSET } from './asset-row-test-utils'
import type { AssetRow } from './dialogs'

// On another Organisation's Moyen, an Éditeur sees only the gestures the server
// lets them make there: requireOperationEditScope refuses the others.
const REFUSED = [
	'common.edit',
	'workspace.equipes.status',
	'workspace.equipes.removeFromTeam',
	'workspace.equipes.assignPerson',
	'workspace.equipes.placeByCoordinates',
	'common.delete',
]

function renderMoyen({
	editRefused,
	editMode = false,
}: { editRefused: boolean; editMode?: boolean }) {
	const props: AssetRowItemProps = {
		asset: {
			row: { ...BASE_ASSET, statusId: 'status-1', teamId: 'team-1' } as AssetRow,
			statuses: [
				{ id: 'status-1', code: 'available', label: 'Disponible', color: '#0a0' },
			] as AssetRowItemProps['asset']['statuses'],
			assetTypes: [],
			crew: [],
			presenceByUser: new Map(),
			position: undefined,
			dispatchProgress: null,
		},
		presentation: {
			selected: false,
			editMode,
			canManage: true,
			editRefused,
			isReadOnlyViewer: false,
			expanded: false,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: vi.fn(),
			onSendToPoi: vi.fn(),
			assignPerson: { sections: () => [], onPick: vi.fn() },
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: vi.fn(),
			onPlaceByCoordinates: vi.fn(),
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: vi.fn(),
			onStartSoloOuting: vi.fn(),
		},
	}
	return render(
		<DndContext>
			<AssetRowItem {...props} />
		</DndContext>,
	)
}

async function menuLabels(editRefused: boolean) {
	const user = userEvent.setup()
	renderMoyen({ editRefused })
	await user.click(screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' }))
	return screen.getAllByRole('menuitem').map((item) => item.textContent)
}

describe('« … » menu of a Moyen, by Organisation', () => {
	it('keeps every gesture on a Moyen the caller may edit', async () => {
		expect(await menuLabels(false)).toEqual(expect.arrayContaining(REFUSED))
	})

	it('keeps only the Operation-wide gestures on another Organisation’s Moyen', async () => {
		expect(await menuLabels(true)).toEqual([
			'workspace.messages.action',
			'workspace.equipes.sendToPoi',
			'workspace.equipes.recallDestination',
			'workspace.soloOuting.startMenu',
			'workspace.equipes.debugPositions.menuLabel',
		])
	})

	it('offers no « Placer sur la carte » on another Organisation’s Moyen', () => {
		renderMoyen({ editRefused: true })
		expect(screen.queryByRole('button', { name: 'workspace.equipes.placeOnMap' })).toBeNull()
	})

	it('offers neither crew assignment nor bin in edit mode on another Organisation’s Moyen', () => {
		renderMoyen({ editRefused: true, editMode: true })
		expect(screen.queryByRole('button', { name: 'common.delete' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'workspace.equipes.assignPersonTo' })).toBeNull()
	})

	it('keeps both in edit mode on a Moyen the caller may edit', () => {
		renderMoyen({ editRefused: false, editMode: true })
		expect(screen.getByRole('button', { name: 'common.delete' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'workspace.equipes.assignPersonTo' })).toBeTruthy()
	})
})
