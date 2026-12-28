import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { SelectionBarActionsProps } from './selection-bar-actions'
import { MoreMenu } from './selection-bar-more-menu'

const MESSAGE = 'workspace.equipes.groupActions.message'

async function openMenu(overrides: Partial<SelectionBarActionsProps> = {}) {
	const props = {
		teams: [{ id: 't-a', name: 'Secteur A' }],
		onMoveToTeam: vi.fn(),
		onNewRouting: vi.fn(),
		messageCount: 3,
		onMessage: vi.fn(),
		...overrides,
	} as unknown as SelectionBarActionsProps
	render(<MoreMenu {...props} />)
	await userEvent.setup().click(screen.getByTestId('selection-bar-more'))
	return props
}

// « Message à chacun », last entry of the « ⋯ » menu.
describe('MoreMenu', () => {
	it('opens « Message à chacun »', async () => {
		const props = await openMenu()
		await userEvent.setup().click(screen.getByRole('menuitem', { name: MESSAGE }))
		expect(props.onMessage).toHaveBeenCalledTimes(1)
	})

	it('greys « Message à chacun » when the caller can write to none of the threads', async () => {
		await openMenu({ messageCount: 0 })
		expect(screen.getByRole('menuitem', { name: MESSAGE }).getAttribute('aria-disabled')).toBe(
			'true',
		)
	})

	it('keeps only « Message à chacun » for whoever may neither move nor route', async () => {
		await openMenu({ teams: null, onNewRouting: null })
		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([MESSAGE])
	})
})
