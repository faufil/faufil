import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from './asset-row-item'
import { renderRow } from './asset-row-test-utils'

// The Coordination panel's Moyen row is the
// highest write-affordance surface in the workspace (edit/delete/dispatch/
// status/place-on-map/message, all behind its "…" menu), so it's the panel
// the ticket names for direct coverage of the read-only seam.

describe('AssetRowItem read-only seam', () => {
	it('shows the row "…" menu (disabled) for a non-managing MEMBER, unchanged from before', () => {
		renderRow({ isReadOnlyViewer: false, canManage: false })
		const menu = screen.getByRole('button', {
			name: 'workspace.equipes.assetRowMenu',
		}) as HTMLButtonElement
		expect(menu.disabled).toBe(true)
	})

	it('enables the row "…" menu for an ADMIN/EDITOR', () => {
		renderRow({ isReadOnlyViewer: false, canManage: true })
		const menu = screen.getByRole('button', {
			name: 'workspace.equipes.assetRowMenu',
		}) as HTMLButtonElement
		expect(menu.disabled).toBe(false)
	})

	it('hides the row "…" menu entirely for an OBSERVER — not merely disabled', () => {
		renderRow({ isReadOnlyViewer: true, canManage: false })
		expect(screen.queryByRole('button', { name: 'workspace.equipes.assetRowMenu' })).toBeNull()
	})

	it('hides "Placer sur la carte" for an OBSERVER when the Moyen has no position yet', () => {
		renderRow({ isReadOnlyViewer: true, position: undefined })
		expect(screen.queryByRole('button', { name: 'workspace.equipes.placeOnMap' })).toBeNull()
	})

	it('still lets an OBSERVER locate a Moyen that already has a position (read-only)', () => {
		renderRow({
			isReadOnlyViewer: true,
			position: {
				lastCapturedAt: new Date().toISOString(),
			} as AssetRowItemProps['asset']['position'],
		})
		const locate = screen.getByRole('button', {
			name: 'workspace.equipes.locate',
		}) as HTMLButtonElement
		expect(locate.disabled).toBe(false)
	})
})

// The freshness chip ("Jamais" when `position` is null) used to nest a
// Popover trigger, which portalled above the row's own action overlay and stole its
// focus on open — intercepting the click meant for "Placer sur la carte" right next
// to it. The glossary trigger moved out to EquipesPanelHeader; nothing under this
// chip should be interactive anymore.
describe('AssetRowItem freshness chip', () => {
	it('renders « Vu il y a » as plain text, with no nested trigger', () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			status: { code: 'unavailable', label: 'Indisponible', color: '#57534e' },
			position: {
				lastCapturedAt: new Date(Date.now() - 30 * 60_000).toISOString(),
			} as AssetRowItemProps['asset']['position'],
		})

		const chip = screen.getByTestId('moyen-last-seen')
		expect(chip.querySelector('button')).toBeNull()
	})

	it('clicking "Placer sur la carte" fires its handler when the Moyen has no position', async () => {
		const user = userEvent.setup()
		const onPlaceOnMap = vi.fn()
		renderRow({ isReadOnlyViewer: false, canManage: true, position: undefined, onPlaceOnMap })

		await user.click(screen.getByRole('button', { name: 'workspace.equipes.placeOnMap' }))
		expect(onPlaceOnMap).toHaveBeenCalledOnce()
	})

	// The issue's own focus scenario: open the freshness glossary, then try the
	// button right next to where the chip used to sit. `withHeader` renders
	// EquipesPanelHeader as a sibling, the way the real Coordination panel composes
	// them — the two now share no DOM ancestry, so opening one can no longer steal
	// focus/pointer-events from the other.
	it('opening the header\'s "fraîcheur" glossary never blocks "Placer sur la carte" below it', async () => {
		const user = userEvent.setup()
		const onPlaceOnMap = vi.fn()
		renderRow({
			isReadOnlyViewer: false,
			canManage: true,
			position: undefined,
			onPlaceOnMap,
			withHeader: true,
		})

		// Open the help first (« ⋯ » › positions help): the "ouvrir l'aide" half.
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.displayMenu' }))
		await user.click(screen.getByRole('menuitem', { name: 'workspace.equipes.positionsHelp' }))
		expect(await screen.findByText('glossary.fraicheur.body')).toBeTruthy()

		// … then try the button the popover used to sit on top of.
		await user.click(screen.getByRole('button', { name: 'workspace.equipes.placeOnMap' }))
		expect(onPlaceOnMap).toHaveBeenCalledOnce()
	})
})
