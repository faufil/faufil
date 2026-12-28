import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

const CREW = [
	{
		id: 'assignment-1',
		userId: 'user-1',
		userName: 'Marion Peyre',
		userImage: null,
		assetId: 'asset-1',
	},
] as unknown as AssetRowItemProps['asset']['crew']
const CREW_MENU = { name: 'workspace.equipes.crewRowMenu' }

function renderCrew(handlers: Partial<AssetRowItemProps['handlers']>) {
	renderRow({ isReadOnlyViewer: false, expanded: true, crew: CREW, handlers })
	return within(screen.getByTestId('asset-crew'))
}

// The « … » of a crew member opens their sheet.
describe('crew row menu', () => {
	it('opens the person sheet, with no greyed-out entry left', async () => {
		const user = userEvent.setup()
		const onOpenPerson = vi.fn()
		await user.click(renderCrew({ onOpenPerson }).getByRole('button', CREW_MENU))
		const entries = screen.getAllByRole('menuitem')
		expect(entries.map((entry) => entry.textContent)).toEqual(['workspace.assetSheet.open'])
		expect(entries.some((entry) => entry.hasAttribute('data-disabled'))).toBe(false)
		await user.click(entries[0] as HTMLElement)
		expect(onOpenPerson).toHaveBeenCalledWith('user-1')
	})

	it('has no menu where the sheet cannot open (public link, closed Operation)', () => {
		const crew = renderCrew({ onOpenPerson: null })
		expect(crew.getByText('Marion Peyre')).toBeTruthy()
		expect(crew.queryByRole('button', CREW_MENU)).toBeNull()
	})
})
