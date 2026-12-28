import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

import { renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// The tile Sources, once in Paramètres › Calques, are edited and deleted
// from the tree: Admin only, never the Éditeur.

beforeEach(() => {
	Object.assign(treeData, sampleTree())
	resetMutations()
})
afterEach(cleanup)

async function openMenu(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
}

describe('LayersPanel, tile Sources', () => {
	it('lets an Admin edit a Source from its menu', async () => {
		renderPanel(true)

		await openMenu('Limites')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Modifier la source' }))

		expect(screen.getByText('Modifier Limites')).toBeTruthy()
	})

	it('lets an Admin delete a Source from its menu', async () => {
		renderPanel(true)

		await openMenu('Limites')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Supprimer' }))

		expect(screen.getByText('Supprimer Limites')).toBeTruthy()
	})

	it('gives an Éditeur neither edit nor delete on a Source', async () => {
		renderPanel('editor')

		await openMenu('Limites')

		expect(screen.queryByRole('menuitem', { name: 'Modifier la source' })).toBeNull()
		expect(screen.queryByRole('menuitem', { name: 'Supprimer' })).toBeNull()
		expect(screen.getByRole('menuitem', { name: 'Déplacer vers…' })).toBeTruthy()
	})

	it('offers no source edit on an image calée', async () => {
		treeData.sources = treeData.sources.map((source) => ({ ...source, kind: 'image' as const }))
		renderPanel(true)

		await openMenu('Limites')

		expect(screen.queryByRole('menuitem', { name: 'Modifier la source' })).toBeNull()
	})
})
