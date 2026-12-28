import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'
import type { WireLayerLink } from './linked/use-layer-links'

// « Exporter en GeoJSON » from a Calque's menu (maquette 12).

beforeEach(() => {
	treeData.features = sampleTree().features
	resetMutations()
})

async function openExport(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
	await userEvent.click(screen.getByRole('menuitem', { name: 'Exporter en GeoJSON' }))
}

describe('LayersPanel, GeoJSON export', () => {
	it('shows what the file holds and leaves out, then asks the server for it', async () => {
		renderPanel('editor')

		await openExport('Comptage')

		const dialog = await screen.findByRole('dialog', { name: 'Exporter « Comptage »' })
		expect(dialog.textContent).toContain('3 points')
		expect(dialog.textContent).toContain('Non inclus : images et tuiles')
		expect((screen.getByLabelText('Nom du fichier') as HTMLInputElement).value).toMatch(
			/^comptage-\d{4}-\d{2}-\d{2}\.geojson$/,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Exporter' }))
		expect(mutateFor('layer.export')).toHaveBeenCalledWith({ id: 'A' })
	})

	it('cannot export a Calque without Objets', async () => {
		renderPanel('editor')

		await openExport('Fonds')

		expect(await screen.findByText('Aucun objet à exporter')).toBeTruthy()
		expect((screen.getByRole('button', { name: 'Exporter' }) as HTMLButtonElement).disabled).toBe(
			true,
		)
	})

	it('says a Calque lié below stays out, and offers no export on the Calque lié itself', async () => {
		renderPanel(
			'editor',
			undefined,
			new Map([['A2', { status: 'ready', featureCount: 3 } as WireLayerLink]]),
		)

		await openExport('Comptage')
		expect(await screen.findByText('Non inclus : images, tuiles et calques liés')).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))

		await userEvent.click(screen.getByRole('button', { name: 'Actions pour « Accès »' }))
		expect(screen.queryByRole('menuitem', { name: 'Exporter en GeoJSON' })).toBeNull()
	})
})
