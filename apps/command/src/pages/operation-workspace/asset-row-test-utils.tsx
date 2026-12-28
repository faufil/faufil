import { DndContext } from '@dnd-kit/core'
import { type RenderResult, render } from '@testing-library/react'
import { vi } from 'vitest'

import { AssetRowCompact } from './asset-row-compact'
import { AssetRowItem, type AssetRowItemProps } from './asset-row-item'
import type { AssetRow } from './dialogs'
import { EquipesPanelHeader } from './equipes-panel-header'

// Shared by the Moyen card's tests (read-only seam, two-line card).
export const BASE_ASSET = {
	id: 'asset-1',
	name: 'Alpha 2',
	temporary: false,
	statusId: null,
	assetTypeId: null,
	teamId: null,
} as unknown as AssetRow

export function renderRow(overrides: {
	isReadOnlyViewer: boolean
	canManage?: boolean
	position?: AssetRowItemProps['asset']['position']
	onPlaceOnMap?: (() => void) | null
	withHeader?: boolean // EquipesPanelHeader as the row's sibling, as in the panel
	handlers?: Partial<AssetRowItemProps['handlers']>
	status?: { code: string | null; label: string; color: string }
	crew?: AssetRowItemProps['asset']['crew']
	presenceByUser?: AssetRowItemProps['asset']['presenceByUser']
	dispatchProgress?: AssetRowItemProps['asset']['dispatchProgress']
	soloOuting?: AssetRowItemProps['asset']['soloOuting']
	alarm?: AssetRowItemProps['asset']['alarm']
	expanded?: boolean
	// Renders the 24 px row of the compact view instead of the card.
	compact?: boolean
	onToggleSelect?: () => void
	row?: Partial<AssetRow>
}): RenderResult {
	const props: AssetRowItemProps = {
		asset: {
			row: { ...BASE_ASSET, statusId: 'status-1', ...overrides.row } as AssetRow,
			statuses: overrides.status
				? ([{ id: 'status-1', ...overrides.status }] as AssetRowItemProps['asset']['statuses'])
				: [],
			assetTypes: [],
			crew: overrides.crew ?? [],
			presenceByUser: overrides.presenceByUser ?? new Map(),
			position: overrides.position,
			dispatchProgress: overrides.dispatchProgress ?? null,
			soloOuting: overrides.soloOuting,
			alarm: overrides.alarm,
		},
		presentation: {
			selected: false,
			editMode: false,
			canManage: overrides.canManage ?? false,
			isReadOnlyViewer: overrides.isReadOnlyViewer,
			expanded: overrides.expanded ?? false,
		},
		handlers: {
			onToggleSelect: overrides.onToggleSelect ?? vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: null,
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: overrides.onPlaceOnMap === undefined ? vi.fn() : overrides.onPlaceOnMap,
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: null,
			...overrides.handlers,
		},
	}
	const Row = overrides.compact ? AssetRowCompact : AssetRowItem
	return render(
		<DndContext>
			{overrides.withHeader && (
				<EquipesPanelHeader
					editMode={false}
					canManage={true}
					operationId="op-1"
					organizationId="org-1"
					assetCount={1}
					allExpanded={false}
					onEndEditMode={vi.fn()}
					onStartEditMode={vi.fn()}
					onToggleExpandAll={vi.fn()}
					compact={false}
					onToggleCompact={vi.fn()}
					filters={{ open: false, activeCount: 0, onToggle: vi.fn() }}
				/>
			)}
			<Row {...props} />
		</DndContext>,
	)
}
