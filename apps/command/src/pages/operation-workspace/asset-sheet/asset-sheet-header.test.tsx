import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from '../asset-row-item'
import { BASE_ASSET } from '../asset-row-test-utils'
import type { AssetRow } from '../dialogs'
import { AssetSheetHeader } from './asset-sheet-header'

function renderHeader(editRefused: boolean) {
	const rowProps: AssetRowItemProps = {
		asset: {
			row: { ...BASE_ASSET, statusId: 'status-1' } as AssetRow,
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
			editMode: false,
			canManage: true,
			editRefused,
			isReadOnlyViewer: false,
			expanded: false,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: null,
			onSendToPoi: vi.fn(),
			assignPerson: null,
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: vi.fn(),
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: vi.fn(),
			onStartSoloOuting: vi.fn(),
		},
	}
	return render(
		<AssetSheetHeader rowProps={rowProps} teamName={null} onClose={vi.fn()} titleRef={null} />,
	)
}

// On another Organisation's Moyen, the sheet of an Éditeur offers only what the
// server lets them do there, like the row's « … » menu.
describe('Header of a Moyen’s sheet, by Organisation', () => {
	it('lets whoever may edit the Moyen change its status and place it', () => {
		renderHeader(false)
		expect(screen.getByRole('button', { name: 'workspace.assetSheet.changeStatus' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'workspace.equipes.placeOnMap' })).toBeTruthy()
	})

	it('keeps Envoyer, Message and the Operation-wide entries for an Éditeur of another Organisation', async () => {
		renderHeader(true)
		expect(screen.queryByRole('button', { name: 'workspace.assetSheet.changeStatus' })).toBeNull()
		expect(screen.getByText('Disponible')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'workspace.equipes.placeOnMap' })).toBeNull()
		expect(screen.getByRole('button', { name: 'workspace.assetSheet.send' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'workspace.messages.action' })).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' }))
		const entries = screen.getAllByRole('menuitem').map((item) => item.textContent)
		expect(entries).not.toContain('common.edit')
		expect(entries).not.toContain('common.delete')
		expect(entries).toContain('workspace.soloOuting.startMenu')
	})
})
