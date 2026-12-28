import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { feature, sampleTree } from '@/lib/layer-tree/fixtures'

import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// Planche v3-paliers — « Couleur » and « Opacité » of a
// Calque by a number attribute, in steps of equal count or as a gradient.

// Ten Objets with 1 to 10 nests, one without a value.
beforeEach(() => {
	const tree = sampleTree()
	treeData.layers = tree.layers
	treeData.features = [...Array.from({ length: 10 }, (_, i) => String(i + 1)), ''].map(
		(nids, index) => ({
			...feature(`o${index}`, 'A1'),
			properties: (nids ? { nids, type: 'nid' } : { type: 'nid' }) as Record<string, string>,
		}),
	)
	resetMutations()
})

async function openSettings() {
	await userEvent.click(screen.getByRole('button', { name: 'Actions pour « Secteurs »' }))
	await userEvent.click(await screen.findByRole('menuitem', { name: 'Réglages et style' }))
	await screen.findByTestId('layer-settings')
}

function setting(property: 'color' | 'opacity') {
	return within(screen.getByTestId(`layer-${property}-setting`))
}

async function byNumber(property: 'color' | 'opacity') {
	await userEvent.click(setting(property).getByRole('button', { name: 'Selon un attribut' }))
	const [attribute] = setting(property).getAllByRole('combobox')
	await userEvent.selectOptions(attribute as HTMLElement, 'nids')
}

function rows(property: 'color' | 'opacity') {
	const list = screen.getByTestId(`layer-${property}-steps`)
	// A row's cells, with the value of its bound field in place of the field.
	return within(list)
		.getAllByRole('listitem')
		.map((row) => {
			const copy = row.cloneNode(true) as HTMLElement
			for (const input of copy.querySelectorAll('input')) input.replaceWith(` ${input.value} `)
			return [...copy.children]
				.map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim())
				.filter(Boolean)
				.join(' · ')
		})
}

function savedRules() {
	const [input] = mutateFor('layer.update').mock.calls.at(-1) ?? []
	return (input as { styleRules: Record<string, unknown> | null }).styleRules
}

describe('LayerSettings, color by a number attribute', () => {
	it('five steps of equal count on the violet ramp, with their counts and « Sans valeur »', async () => {
		renderPanel(true)
		await openSettings()
		await byNumber('color')
		expect(rows('color')).toEqual([
			'1 à 3 · 2',
			'3 à 5 · 2',
			'5 à 7 · 2',
			'7 à 9 · 2',
			'9 à 10 · 2',
			'Sans valeur · 1',
		])
		const ramps = setting('color').getAllByRole('button', { name: /^Dégradé (?!continu)/ })
		expect(ramps.map((button) => button.getAttribute('aria-label'))).toEqual([
			'Dégradé violet',
			'Dégradé ocre',
			"Dégradé vert d'eau",
			'Dégradé bleu',
			'Dégradé rouge',
		])
		expect(ramps[0]?.getAttribute('aria-pressed')).toBe('true')
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.color).toEqual({
			mode: 'steps',
			attribute: 'nids',
			ramp: 'violet',
			breaks: [1, 3, 5, 7, 9, 10],
			count: 5,
		})
	})

	it('changing a bound changes the counts shown and the saved steps', async () => {
		renderPanel(true)
		await openSettings()
		await byNumber('color')
		const bound = setting('color').getByRole('textbox', { name: 'Borne haute de 3 à 5' })
		await userEvent.clear(bound)
		await userEvent.type(bound, '6{Enter}')
		expect(rows('color').slice(0, 3)).toEqual(['1 à 3 · 2', '3 à 6 · 3', '6 à 7 · 1'])
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.color).toMatchObject({ breaks: [1, 3, 6, 7, 9, 10] })
	})

	it('the red ramp is picked by hand only; three steps and a gradient on demand', async () => {
		renderPanel(true)
		await openSettings()
		await byNumber('color')
		await userEvent.click(setting('color').getByRole('button', { name: 'Dégradé rouge' }))
		const count = setting('color').getByRole('combobox', { name: 'Nombre de paliers' })
		await userEvent.selectOptions(count, '3')
		expect(rows('color')).toEqual(['1 à 4 · 3', '4 à 7 · 3', '7 à 10 · 4', 'Sans valeur · 1'])
		await userEvent.click(setting('color').getByRole('button', { name: 'Dégradé continu' }))
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.color).toEqual({
			mode: 'gradient',
			attribute: 'nids',
			ramp: 'red',
			min: 1,
			max: 10,
		})
	})

	it('picking a text attribute from the steps shows its classes', async () => {
		renderPanel(true)
		await openSettings()
		await byNumber('color')
		const [attribute] = setting('color').getAllByRole('combobox')
		await userEvent.selectOptions(attribute as HTMLElement, 'type')
		expect(screen.queryByTestId('layer-color-steps')).toBeNull()
		expect(screen.getByTestId('layer-color-classes')).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.color).toMatchObject({ mode: 'classes', attribute: 'type' })
	})
})

describe('LayerSettings, opacity by a number attribute', () => {
	it('runs between two percentages', async () => {
		renderPanel(true)
		await openSettings()
		await byNumber('opacity')
		expect(rows('opacity')[0]).toBe('20 % · 1 à 3 · 2')
		const highest = setting('opacity').getByRole('spinbutton', { name: 'Opacité la plus forte' })
		await userEvent.clear(highest)
		await userEvent.type(highest, '60')
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.opacity).toMatchObject({ mode: 'steps', from: 20, to: 60 })
		expect(savedRules()?.color).toBeUndefined()
	})
})
