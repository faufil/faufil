import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

import {
	mutateFor,
	renderPanel,
	resetMutations,
	treeData,
} from '../layers-panel/layers-panel.test-kit'

// The Calques tab on a phone: rows sized for a finger, one « Ajouter », and
// every row's « ⋯ » holding what the desktop does by hover and by drag and drop.

const setSheetHeight = vi.fn()
vi.mock('./use-phone-map', () => ({ usePhoneMap: () => true }))
vi.mock('../workspace-context', () => ({
	useOperationWorkspace: () => ({ phoneSheet: { setSheetHeight } }),
}))

beforeEach(() => {
	Object.assign(treeData, sampleTree())
	resetMutations()
	setSheetHeight.mockClear()
})

async function openMenu(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
}

describe('PhoneLayerRow', () => {
	it('shows what a Calque holds under its name, and no drag handle nor eye', () => {
		renderPanel(true)

		const fonds = screen.getByRole('treeitem', { name: 'Fonds' })
		expect(within(fonds).getByText('1 élément')).toBeTruthy()
		const comptage = screen.getByRole('treeitem', { name: 'Comptage' })
		expect(within(comptage).getByText('3 éléments')).toBeTruthy()
		expect(screen.queryByRole('button', { name: /^Déplacer « / })).toBeNull()
		expect(screen.queryByRole('button', { name: /par défaut pour les utilisateurs/ })).toBeNull()
	})

	it('moves a Calque up from its menu, without dragging it', async () => {
		renderPanel(true)

		await openMenu('Fonds')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Monter' }))

		expect(mutateFor('layer.move')).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'layer', id: 'B' }),
		)
	})

	it('files a Calque in a folder from « Déplacer vers… »', async () => {
		renderPanel(true)

		await openMenu('Fonds')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Déplacer vers…' }))

		expect(await screen.findByRole('dialog')).toBeTruthy()
	})

	it('hides a Calque by default for users from its menu', async () => {
		renderPanel(true)

		await openMenu('Fonds')
		await userEvent.click(
			screen.getByRole('menuitem', { name: 'Masquer par défaut pour les utilisateurs' }),
		)

		expect(mutateFor('layer.update')).toHaveBeenCalledWith({ id: 'B', defaultVisible: false })
	})

	it('raises the panel for the settings and lowers it to draw', async () => {
		const workspace = renderPanel(true)

		await openMenu('Comptage')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Dessiner' }))
		await userEvent.click(await screen.findByRole('menuitem', { name: 'Ligne' }))
		expect(setSheetHeight).toHaveBeenLastCalledWith('low')
		expect(workspace.setDrawTool).toHaveBeenCalledWith('LineString')

		await openMenu('Comptage')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Réglages et style' }))
		expect(setSheetHeight).toHaveBeenLastCalledWith('high')
	})

	it('gives an Observer the boxes but no menu', () => {
		renderPanel(false)

		expect(screen.getByRole('checkbox', { name: 'Masquer « Fonds » sur ma carte' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: /^Actions pour/ })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
	})
})

describe('PhoneLayersHeader', () => {
	it('gathers import, catalog, new Calque and drawing under « Ajouter »', async () => {
		const workspace = renderPanel(true)

		await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
		for (const name of ['Importer un fichier', 'Ajouter depuis le catalogue', 'Nouveau calque'])
			expect(screen.getByRole('menuitem', { name })).toBeTruthy()
		await userEvent.click(screen.getByRole('menuitem', { name: 'Dessiner un polygone' }))

		expect(setSheetHeight).toHaveBeenCalledWith('low')
		expect(workspace.setDrawTool).toHaveBeenCalledWith('Polygon')
	})

	it('opens the search from its button', async () => {
		renderPanel(true)
		expect(screen.queryByRole('textbox')).toBeNull()

		await userEvent.click(screen.getByRole('button', { name: 'Chercher un calque ou un objet' }))

		expect(screen.getByRole('textbox', { name: 'Chercher un calque ou un objet' })).toBeTruthy()
	})
})
