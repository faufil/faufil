import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { feature, sampleTree } from '@/lib/layer-tree/fixtures'

import { makeLayerWorkspace, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'
import type { WireLayerLink } from './linked/use-layer-links'

// Drawing and converting from the tree's menus.

beforeEach(() => {
	treeData.features = [
		...sampleTree().features,
		{
			...feature('fz', 'A', 'Secteur nord'),
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[0, 0],
						[1, 0],
						[1, 1],
						[0, 0],
					],
				],
			},
		},
		{
			...feature('fl', 'A', 'Sentier'),
			geometry: {
				type: 'LineString',
				coordinates: [
					[0, 0],
					[1, 1],
				],
			},
		},
	]
	resetMutations()
})

async function openMenu(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
}

describe('LayersPanel, drawing and converting from the menus', () => {
	it('Dessiner > Ligne in a Calque makes it the destination and arms the tool', async () => {
		const workspace = renderPanel(true)

		await openMenu('Comptage')
		await userEvent.click(screen.getByRole('menuitem', { name: 'Dessiner' }))
		await userEvent.click(await screen.findByRole('menuitem', { name: 'Ligne' }))

		expect(workspace.setDrawLayerId).toHaveBeenCalledWith('A')
		expect(workspace.selectLayerItem).toHaveBeenCalledWith('A')
		expect(workspace.setDrawTool).toHaveBeenCalledWith('LineString')
	})

	it('Ajouter > Dessiner un point leaves the destination to the selection', async () => {
		const workspace = renderPanel(true)

		await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
		await userEvent.click(screen.getByRole('menuitem', { name: 'Dessiner un point' }))

		expect(workspace.setDrawLayerId).toHaveBeenCalledWith(null)
		expect(workspace.setDrawTool).toHaveBeenCalledWith('Point')
	})

	it('offers Convertir en POI on a point, en Zone on a polygon, nothing on a line', async () => {
		renderPanel(true)

		await openMenu('Point bis')
		expect(screen.getByRole('menuitem', { name: 'Convertir en POI' })).toBeTruthy()
		await userEvent.keyboard('{Escape}')

		await openMenu('Secteur nord')
		expect(screen.getByRole('menuitem', { name: 'Convertir en Zone' })).toBeTruthy()
		await userEvent.keyboard('{Escape}')

		await openMenu('Sentier')
		expect(screen.queryByRole('menuitem', { name: /Convertir/ })).toBeNull()
	})

	it('gives a Calque lié no Dessiner entry', async () => {
		renderPanel(
			true,
			makeLayerWorkspace(),
			new Map([['A', { status: 'ready', featureCount: 3 } as WireLayerLink]]),
		)

		await openMenu('Comptage')

		expect(screen.queryByRole('menuitem', { name: 'Dessiner' })).toBeNull()
	})

	it('gives an Observer neither Dessiner nor Convertir', () => {
		renderPanel(false)

		expect(screen.queryByRole('button', { name: /^Actions pour/ })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
	})
})
