import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { makeLayerWorkspace, mutateFor, renderPanel, resetMutations } from './layers-panel.test-kit'

beforeEach(() => {
	resetMutations()
})

describe('LayersPanel', () => {
	it('gives an Observer the tree without handle, add button or row menu', () => {
		renderPanel(false)

		expect(screen.getByText('Comptage')).toBeTruthy()
		expect(screen.getByText('Point bis')).toBeTruthy()
		expect(screen.getByText(/Lecture seule/)).toBeTruthy()
		expect(screen.queryByRole('button', { name: /^Déplacer «/ })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
		expect(screen.queryByRole('button', { name: /^Actions pour/ })).toBeNull()
	})

	it('offers the handle, the row menu and the add button to an Éditeur', () => {
		renderPanel(true)

		expect(screen.getByRole('button', { name: 'Déplacer « Comptage »' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Actions pour « Comptage »' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ajouter' })).toBeTruthy()
	})

	const hideComptage = { name: 'Masquer « Comptage » sur ma carte' }

	it('the box of a row only changes my map, for an Observer too', async () => {
		const workspace = renderPanel(false)

		await userEvent.click(screen.getByRole('checkbox', hideComptage))

		expect(workspace.toggleLocalVisibility).toHaveBeenCalledWith('A', true)
		expect(mutateFor('layer.update')).not.toHaveBeenCalled()
	})

	it('the box of an Éditeur does not touch the shared default', async () => {
		const workspace = renderPanel(true)

		await userEvent.click(screen.getByRole('checkbox', hideComptage))

		expect(workspace.toggleLocalVisibility).toHaveBeenCalledWith('A', true)
		expect(mutateFor('layer.update')).not.toHaveBeenCalled()
	})

	it('shows a dash on a Calque whose content is partly unchecked', () => {
		const workspace = makeLayerWorkspace()
		workspace.visibilityOverrides = { f1: false }
		renderPanel(false, workspace)

		const box = screen.getByRole('checkbox', hideComptage) as HTMLInputElement
		expect(box.indeterminate).toBe(true)
	})

	it("unchecking a Calque leaves its children's boxes as they were", () => {
		const workspace = makeLayerWorkspace()
		workspace.visibilityOverrides = { A: false }
		renderPanel(false, workspace)

		const parent = screen.getByRole('checkbox', { name: 'Afficher « Comptage » sur ma carte' })
		const child = screen.getByRole('checkbox', { name: 'Masquer « Point bis » sur ma carte' })
		expect((parent as HTMLInputElement).checked).toBe(false)
		expect((child as HTMLInputElement).checked).toBe(true)
	})

	it('gives an Observer no eye', () => {
		renderPanel(false)

		expect(screen.queryByRole('button', { name: /par défaut pour les utilisateurs/ })).toBeNull()
	})

	it('the eye of an Éditeur sets the shared default, never a local choice', async () => {
		const workspace = makeLayerWorkspace()
		workspace.visibilityOverrides = { A: false }
		renderPanel(true, workspace)

		await userEvent.click(
			screen.getByRole('button', { name: 'Masquer « Comptage » par défaut pour les utilisateurs' }),
		)

		expect(mutateFor('layer.update')).toHaveBeenCalledWith({ id: 'A', defaultVisible: false })
		expect(workspace.toggleLocalVisibility).not.toHaveBeenCalled()
	})

	it('the eye of a Source sets its shared default', async () => {
		renderPanel(true)

		await userEvent.click(
			screen.getByRole('button', { name: 'Masquer « Limites » par défaut pour les utilisateurs' }),
		)

		expect(mutateFor('layer.updateSource')).toHaveBeenCalledWith({
			id: 's0',
			defaultVisible: false,
		})
	})

	it('gives an Objet no eye', () => {
		renderPanel(true)

		expect(screen.queryByRole('button', { name: /« Point bis » par défaut/ })).toBeNull()
	})

	it('shows the opacity slider under the selected raster Source only', () => {
		const workspace = makeLayerWorkspace()
		workspace.selectedLayerItemId = 's0'
		renderPanel(false, workspace)

		expect(screen.getAllByRole('slider')).toHaveLength(1)
	})

	it('carries no help text under the tree', () => {
		renderPanel(false)

		expect(screen.queryByText(/ce poste/)).toBeNull()
		expect(screen.queryByText(/Au clavier/)).toBeNull()
	})

	it('Maj + arrow asks the server for the same move a drop would', () => {
		renderPanel(true)

		fireEvent.keyDown(screen.getByTestId('layer-row-A2'), { key: 'ArrowUp', shiftKey: true })

		expect(mutateFor('layer.move')).toHaveBeenCalledWith({
			kind: 'layer',
			id: 'A2',
			parentLayerId: 'A',
			index: 0,
		})
	})

	it('selects a row and asks the map to frame it', async () => {
		const workspace = renderPanel(false)

		await userEvent.click(screen.getByText('Point bis'))

		expect(workspace.selectLayerItem).toHaveBeenCalledWith('f3')
		expect(workspace.frameLayerItem).toHaveBeenCalledWith({ kind: 'feature', id: 'f3' })
	})

	it('filters the tree by name', async () => {
		renderPanel(false)

		await userEvent.type(screen.getByPlaceholderText('Chercher un calque ou un objet'), 'acces')

		expect(screen.getByText('Accès')).toBeTruthy()
		expect(screen.queryByText('Fonds')).toBeNull()
	})
})
