import { DndContext } from '@dnd-kit/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AssetRowItem, type AssetRowItemProps } from './asset-row-item'
import { BASE_ASSET } from './asset-row-test-utils'
import type { AssetRow, MemberRow } from './dialogs'
import { EquipesPanelHeader } from './equipes-panel-header'
import { memberPoolState } from './equipes-panel-parts'
import { UnassignedMembersPool } from './unassigned-members-pool'

// The lighter edit mode of the Coordination panel (capture 6).

const STATUS = { id: 'status-1', code: null, label: 'Disponible', color: '#16a34a' }

function renderEditCard(onDelete = vi.fn()) {
	const props: AssetRowItemProps = {
		asset: {
			row: { ...BASE_ASSET, statusId: STATUS.id } as AssetRow,
			statuses: [STATUS] as AssetRowItemProps['asset']['statuses'],
			assetTypes: [],
			crew: [],
			presenceByUser: new Map(),
			position: undefined,
			dispatchProgress: null,
		},
		presentation: {
			selected: false,
			editMode: true,
			canManage: true,
			isReadOnlyViewer: false,
			expanded: false,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: null,
			onEdit: vi.fn(),
			onDelete,
			onViewOnMap: vi.fn(),
			onPlaceOnMap: vi.fn(),
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: null,
		},
	}
	return render(
		<DndContext>
			<AssetRowItem {...props} />
		</DndContext>,
	)
}

describe('Coordination edit mode', () => {
	it('exits through a labelled « Terminer » button, not a bare check icon', async () => {
		const onEndEditMode = vi.fn()
		render(
			<EquipesPanelHeader
				editMode={true}
				canManage={false}
				operationId="op-1"
				organizationId="org-1"
				assetCount={1}
				allExpanded={false}
				onEndEditMode={onEndEditMode}
				onStartEditMode={vi.fn()}
				onToggleExpandAll={vi.fn()}
				compact={false}
				onToggleCompact={vi.fn()}
				filters={{ open: false, activeCount: 0, onToggle: vi.fn() }}
			/>,
		)
		const done = screen.getByRole('button', { name: 'workspace.equipes.endEditMode' })
		expect(done.textContent).toBe('workspace.equipes.endEditMode')
		await userEvent.click(done)
		expect(onEndEditMode).toHaveBeenCalledOnce()
	})

	it('shows a Moyen as handle, pastille, name and bin, without the status line', async () => {
		const onDelete = vi.fn()
		renderEditCard(onDelete)
		const card = screen.getByTestId('asset-row')
		within(card).getByRole('button', { name: 'workspace.equipes.dragHandle' })
		within(card).getByText('Alpha 2')
		expect(within(card).queryByText('Disponible')).toBeNull()
		expect(within(card).queryByTestId('asset-row-status-band')).toBeNull()
		expect(within(card).queryByRole('button', { name: 'workspace.equipes.locate' })).toBeNull()
		await userEvent.click(within(card).getByRole('button', { name: 'common.delete' }))
		expect(onDelete).toHaveBeenCalledOnce()
	})

	it('leaves a public link service account out of « Membres non affectés »', () => {
		const member = (userId: string, isPublicLinkService: boolean) =>
			({ userId, userName: userId, isPublicLinkService }) as MemberRow
		const members = [member('Alice Martin', false), member('Lien public — Observateurs', true)]
		const { unassignedMembers } = memberPoolState({
			activeAssignments: [],
			members,
			canAddMember: false,
			editMode: true,
		})
		render(
			<DndContext>
				<UnassignedMembersPool
					unassignedMembers={unassignedMembers}
					presenceByUser={new Map()}
					onAddMember={null}
				/>
			</DndContext>,
		)
		expect(screen.getAllByTestId('pool-member-row').map((row) => row.dataset.userId)).toEqual([
			'Alice Martin',
		])
		expect(screen.queryByText(/Lien public/)).toBeNull()
	})
})
