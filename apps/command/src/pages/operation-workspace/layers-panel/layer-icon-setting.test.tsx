import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { feature, sampleTree } from '@/lib/layer-tree/fixtures'

import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// « Icône » in a Calque's settings.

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
		{ ...feature('f1', 'A1', 'CHU'), properties: { type: 'hôpital', lits: '900' } },
		{ ...feature('f2', 'A1', 'P1'), properties: { type: 'parking', lits: '0' } },
		{ ...feature('f3', 'A1', 'P2'), properties: { type: 'parking', lits: '0' } },
		{ ...feature('f4', 'A1', 'Chez Paul'), properties: { type: 'restaurant', lits: '0' } },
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

async function chooseIcon(trigger: HTMLElement, search: string, name: string) {
	await userEvent.click(trigger)
	await userEvent.type(await screen.findByLabelText('Rechercher une icône'), search)
	await userEvent.click(await screen.findByRole('button', { name }))
}

function lastSaved() {
	return mutateFor('layer.update').mock.calls.at(-1)?.[0]
}

describe('LayerIconSetting', () => {
	it('gives a class per text value, none with an icon until one is chosen', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		const setting = screen.getByTestId('layer-icon-setting')
		await userEvent.click(within(setting).getByRole('button', { name: 'Selon un attribut' }))
		// Only the text attributes.
		const select = within(setting).getByRole('combobox', { name: 'Icône' })
		expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['type'])
		const classes = within(setting).getByTestId('layer-icon-classes')
		expect(
			within(classes)
				.getAllByRole('listitem')
				.map((li) => li.textContent),
		).toEqual(['parking2', 'hôpital1', 'restaurant1'])
		await chooseIcon(
			within(classes).getByRole('button', { name: "Changer l'icône de « hôpital »" }),
			'hôpital',
			'Hôpital',
		)
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(lastSaved().styleRules).toEqual({
			icon: {
				mode: 'classes',
				attribute: 'type',
				classes: [
					{ value: 'parking', icon: null },
					{ value: 'hôpital', icon: 'Hospital' },
					{ value: 'restaurant', icon: null },
				],
				other: null,
			},
		})
	})

	it('an icon removed from the catalog shows an empty slot', async () => {
		treeData.layers = treeData.layers.map((layer) =>
			layer.id === 'A1'
				? { ...layer, styleRules: { icon: { mode: 'fixed', icon: 'RemovedSince' } } }
				: layer,
		)
		renderPanel(true)
		await openSettings('Secteurs')
		const setting = screen.getByTestId('layer-icon-setting')
		const slot = within(setting).getByRole('button', { name: "Changer l'icône" })
		expect(slot.getAttribute('data-icon')).toBe('')
	})

	it('combines with the size and the color on the same Calque', async () => {
		renderPanel(true)
		await openSettings('Secteurs')
		const icon = screen.getByTestId('layer-icon-setting')
		await userEvent.click(within(icon).getByRole('button', { name: 'Fixe' }))
		const size = screen.getByTestId('layer-size-setting')
		await userEvent.click(within(size).getByRole('button', { name: 'Selon un attribut' }))
		const color = screen.getByTestId('layer-color-setting')
		await userEvent.click(within(color).getByRole('button', { name: 'Selon un attribut' }))
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(Object.keys(lastSaved().styleRules).sort()).toEqual(['color', 'icon', 'size'])
		expect(lastSaved().styleRules.icon).toEqual({ mode: 'fixed', icon: 'MapPin' })
	})

	it('is absent from a Calque of polygons', async () => {
		renderPanel(true)
		await openSettings('Accès')
		expect(screen.queryByTestId('layer-icon-setting')).toBeNull()
	})
})
