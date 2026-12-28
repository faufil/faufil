import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { feature, sampleTree } from '@/lib/layer-tree/fixtures'

import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// « Taille des points » in a Calque's settings.

const square: [number, number][] = [
	[0, 0],
	[1, 0],
	[1, 1],
	[0, 0],
]

beforeEach(() => {
	const tree = sampleTree()
	treeData.layers = tree.layers
	treeData.features = [
		{ ...feature('f1', 'A1', 'Bassin Nord'), properties: { capacite: '100', type: 'Bassin' } },
		{ ...feature('f2', 'A1', 'Citerne'), properties: { capacite: '400', type: 'Citerne' } },
		{
			...feature('z1', 'A2', 'Zone'),
			geometry: { type: 'Polygon', coordinates: [square] },
			properties: { surface: '12' },
		},
	]
	resetMutations()
})

async function openSettings(name: string) {
	await userEvent.click(screen.getByRole('button', { name: `Actions pour « ${name} »` }))
	await userEvent.click(await screen.findByRole('menuitem', { name: 'Réglages et style' }))
	await screen.findByTestId('layer-settings')
}

describe('LayerSizeSetting', () => {
	it('sizes the points by a number attribute, from 5 to 22 px and its largest value', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		const setting = screen.getByTestId('layer-size-setting')
		await userEvent.click(within(setting).getByRole('button', { name: 'Selon un attribut' }))
		// Only the number attributes, with their range.
		const select = within(setting).getByRole('combobox', { name: 'Taille des points' })
		const options = [...select.querySelectorAll('option')].map((o) => o.textContent)
		expect(options).toEqual(['capacite · 100 à 400'])
		// Typed digit by digit: « 3 » alone never becomes a radius.
		const large = within(setting).getByRole('spinbutton', { name: /plus grands/ })
		await userEvent.clear(large)
		await userEvent.type(large, '30{Enter}')
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(mutateFor('layer.update')).toHaveBeenCalledWith(
			expect.objectContaining({
				id: 'A1',
				styleRules: {
					size: { mode: 'attribute', attribute: 'capacite', minRadius: 5, maxRadius: 30, max: 400 },
				},
			}),
			expect.anything(),
		)
	})

	it('the two radii never cross, and none goes past 40 px', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		const setting = screen.getByTestId('layer-size-setting')
		await userEvent.click(within(setting).getByRole('button', { name: 'Selon un attribut' }))
		const small = within(setting).getByRole('spinbutton', { name: /plus petits/ })
		const large = within(setting).getByRole('spinbutton', { name: /plus grands/ })
		fireEvent.change(small, { target: { value: '60' } })
		fireEvent.blur(small)
		expect((small as HTMLInputElement).value).toBe('40')
		expect((large as HTMLInputElement).value).toBe('40')
	})

	it('combines with the color and the label on the same Calque', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		const size = screen.getByTestId('layer-size-setting')
		await userEvent.click(within(size).getByRole('button', { name: 'Selon un attribut' }))
		const color = screen.getByTestId('layer-color-setting')
		await userEvent.click(within(color).getByRole('button', { name: 'Selon un attribut' }))
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		const sent = mutateFor('layer.update').mock.calls.at(-1)?.[0]
		expect(Object.keys(sent.styleRules).sort()).toEqual(['color', 'size'])
	})

	it('is absent from a Calque of polygons', async () => {
		renderPanel(true)
		await openSettings('Accès')
		expect(screen.queryByTestId('layer-size-setting')).toBeNull()
		// Still there on the parent, whose sub-Calque has points.
		await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
		await openSettings('Comptage')
		expect(screen.getByTestId('layer-size-setting')).toBeTruthy()
	})
})
