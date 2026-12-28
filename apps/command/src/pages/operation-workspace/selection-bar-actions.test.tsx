import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SelectionBarActions, type SelectionBarActionsProps } from './selection-bar-actions'

const STATUSES = [
	{ id: 's-available', label: 'Disponible', color: '#16a34a', code: 'available' },
	{ id: 's-oos', label: 'Hors service', color: '#b91c1c', code: 'out_of_service' },
]

function renderActions(overrides: Partial<SelectionBarActionsProps> = {}) {
	const props: SelectionBarActionsProps = {
		count: 3,
		statuses: STATUSES,
		outOfServiceNeedsConfirm: false,
		onSetStatus: vi.fn(),
		recallCount: 2,
		onRecall: vi.fn(),
		onFrame: vi.fn(),
		teams: [{ id: 't-a', name: 'Secteur A' }],
		onMoveToTeam: vi.fn(),
		onNewRouting: vi.fn(),
		messageCount: 3,
		onMessage: vi.fn(),
		...overrides,
	}
	render(<SelectionBarActions {...props} />)
	return props
}

// The grouped actions of the selection bar.
describe('SelectionBarActions', () => {
	it('offers the statuses of the Operation and applies the one chosen', async () => {
		const user = userEvent.setup()
		const props = renderActions()
		await user.click(screen.getByTestId('selection-bar-status'))
		await user.click(screen.getByRole('menuitem', { name: 'Disponible' }))
		expect(props.onSetStatus).toHaveBeenCalledWith('s-available')
	})

	it('asks before Hors service when a Moyen has a Tournée', async () => {
		const user = userEvent.setup()
		const props = renderActions({ outOfServiceNeedsConfirm: true })
		await user.click(screen.getByTestId('selection-bar-status'))
		await user.click(screen.getByRole('menuitem', { name: 'Hors service' }))
		expect(props.onSetStatus).not.toHaveBeenCalled()
		expect(screen.getByText('workspace.equipes.groupActions.outOfServiceDescription')).toBeDefined()
		await user.click(
			screen.getByRole('button', { name: 'workspace.equipes.groupActions.outOfServiceConfirm' }),
		)
		expect(props.onSetStatus).toHaveBeenCalledWith('s-oos')
	})

	it('sets Hors service at once when no Moyen has a Tournée', async () => {
		const user = userEvent.setup()
		const props = renderActions({ outOfServiceNeedsConfirm: false })
		await user.click(screen.getByTestId('selection-bar-status'))
		await user.click(screen.getByRole('menuitem', { name: 'Hors service' }))
		expect(props.onSetStatus).toHaveBeenCalledWith('s-oos')
		expect(screen.queryByRole('alertdialog')).toBeNull()
	})

	it('counts the Moyens with a destination, and greys the button when none has one', async () => {
		const user = userEvent.setup()
		const props = renderActions({ recallCount: 2 })
		const recall = screen.getByTestId('selection-bar-recall')
		expect(recall.textContent).toContain('2')
		await user.click(recall)
		expect(props.onRecall).toHaveBeenCalledTimes(1)
	})

	it('greys « Annuler la destination » without any destination', () => {
		renderActions({ recallCount: 0 })
		expect((screen.getByTestId('selection-bar-recall') as HTMLButtonElement).disabled).toBe(true)
	})

	it('greys « Cadrer » when no selected Moyen has a position', () => {
		renderActions({ onFrame: null })
		expect((screen.getByTestId('selection-bar-frame') as HTMLButtonElement).disabled).toBe(true)
	})

	it('moves to a Team or to Sans équipe from the « ⋯ » menu', async () => {
		const user = userEvent.setup()
		const props = renderActions()
		await user.click(screen.getByTestId('selection-bar-more'))
		screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.moveToTeam' }).focus()
		await user.keyboard('{ArrowRight}')
		await user.click(await screen.findByRole('menuitem', { name: 'workspace.equipes.noTeam' }))
		expect(props.onMoveToTeam).toHaveBeenCalledWith(null)
	})

	it('opens « Nouveau routage » from the « ⋯ » menu', async () => {
		const user = userEvent.setup()
		const props = renderActions()
		await user.click(screen.getByTestId('selection-bar-more'))
		await user.click(
			screen.getByRole('menuitem', { name: 'workspace.equipes.groupActions.newRouting' }),
		)
		expect(props.onNewRouting).toHaveBeenCalledTimes(1)
	})

	it('hides what the caller may not do', async () => {
		const user = userEvent.setup()
		renderActions({ teams: null })
		await user.click(screen.getByTestId('selection-bar-more'))
		expect(
			screen.queryByRole('menuitem', { name: 'workspace.equipes.groupActions.moveToTeam' }),
		).toBeNull()
	})
})
