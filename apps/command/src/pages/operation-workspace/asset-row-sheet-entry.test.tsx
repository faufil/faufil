import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderRow } from './asset-row-test-utils'

const MENU = { name: 'workspace.equipes.assetRowMenu' }
const entries = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

// « Voir la fiche » comes first in the « … » of a Moyen, for every role.
describe('« Voir la fiche » in a Moyen’s « … » menu', () => {
	it('comes first for whoever manages, before the usual entries', async () => {
		const onOpenSheet = vi.fn()
		renderRow({ isReadOnlyViewer: false, canManage: true, handlers: { onOpenSheet } })
		await userEvent.click(screen.getByRole('button', MENU))
		expect(entries()[0]).toBe('workspace.assetSheet.open')
		expect(entries()).toContain('common.edit')
		await userEvent.click(screen.getByRole('menuitem', { name: 'workspace.assetSheet.open' }))
		expect(onOpenSheet).toHaveBeenCalledOnce()
	})

	it('is the only entry an Observateur gets', async () => {
		renderRow({ isReadOnlyViewer: true, handlers: { onOpenSheet: vi.fn() } })
		await userEvent.click(screen.getByRole('button', MENU))
		expect(entries()).toEqual(['workspace.assetSheet.open'])
	})

	it('leaves a Membre only what they may do: the sheet, and writing to the Moyen', async () => {
		renderRow({
			isReadOnlyViewer: false,
			canManage: false,
			handlers: { onOpenSheet: vi.fn(), onMessage: vi.fn() },
		})
		await userEvent.click(screen.getByRole('button', MENU))
		expect(entries()).toEqual(['workspace.assetSheet.open', 'workspace.messages.action'])
	})

	it('is absent where no sheet can open (public link, closed Operation)', () => {
		renderRow({ isReadOnlyViewer: true })
		expect(screen.queryByRole('button', MENU)).toBeNull()
	})

	it('works the same from the compact row', async () => {
		renderRow({ isReadOnlyViewer: true, compact: true, handlers: { onOpenSheet: vi.fn() } })
		await userEvent.click(screen.getByRole('button', MENU))
		expect(entries()).toEqual(['workspace.assetSheet.open'])
	})
})
