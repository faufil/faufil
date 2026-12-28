import { DndContext } from '@dnd-kit/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { TeamBox } from './asset-row-item'
import type { TeamRow } from './dialogs'

describe('TeamBox', () => {
	// Capture 6 draws select-all and message in the edit-mode header; the handle
	// and the bin stay instead. Cards sit on the panel, no grey box.
	it('keeps handle and bin in the edit-mode Team header, cards without a grey box', () => {
		const team = { id: 'team-1', name: 'Binôme B1' } as TeamRow
		render(
			<DndContext>
				<TeamBox
					team={team}
					editMode={true}
					onDeleteTeam={vi.fn()}
					onMessage={null}
					assetIds={['asset-1']}
					availability={{ available: 1, total: 1 }}
					selectedAssetIds={new Set()}
					onToggleSelect={vi.fn()}
				>
					<div data-testid="card" />
				</TeamBox>
			</DndContext>,
		)
		screen.getByRole('button', { name: 'workspace.equipes.dragHandle' })
		screen.getByRole('button', { name: 'common.delete' })
		expect(screen.queryByRole('checkbox')).toBeNull()
		expect(screen.queryByRole('button', { name: 'workspace.messages.action' })).toBeNull()
		const cardBox = screen.getByTestId('card').parentElement as HTMLElement
		expect(cardBox.className).not.toMatch(/\bbg-|\bp-\d/)
	})
})
