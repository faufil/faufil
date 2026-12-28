import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderRow } from './asset-row-test-utils'

// Every entry of the Moyen's « … » menu carries an icon, so their labels line up.
describe('AssetRowItem « … » menu', () => {
	it('gives every entry an icon, « Statut » and « Retirer de l’équipe » included', async () => {
		const user = userEvent.setup()
		renderRow({ isReadOnlyViewer: false, canManage: true, row: { teamId: 'team-1' } })
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.assetRowMenu' }))
		const items = screen.getAllByRole('menuitem')
		expect(items.map((item) => item.textContent)).toEqual(
			expect.arrayContaining([
				'workspace.equipes.status',
				'workspace.equipes.removeFromTeam',
				'workspace.equipes.debugPositions.menuLabel',
			]),
		)
		for (const item of items) expect(item.querySelector('svg')).not.toBeNull()
	})
})
