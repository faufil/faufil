import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { colorClassRule } from '@/lib/layer-tree/class-rules'
import { feature, sampleTree } from '@/lib/layer-tree/fixtures'
import { linkNumberSource } from '@/lib/layer-tree/number-rules'

import { LayerClassSetting } from './layer-class-setting'
import { mutateFor, renderPanel, resetMutations, treeData } from './layers-panel.test-kit'

// « Couleur » and « Opacité » of a Calque, by class of a
// text attribute, in the Calque's settings.

const TYPES = ['Citerne', 'Citerne', 'Citerne', 'Poteau', 'Poteau', 'Bassin']

beforeEach(() => {
	const tree = sampleTree()
	treeData.layers = tree.layers
	treeData.features = TYPES.map((type, index) => ({
		...feature(`o${index}`, 'A1'),
		properties: { type, etat: index === 0 ? 'hors service' : 'ok' },
	}))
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

function savedRules() {
	const [input] = mutateFor('layer.update').mock.calls.at(-1) ?? []
	return (input as { styleRules: Record<string, unknown> | null }).styleRules
}

async function byAttribute(property: 'color' | 'opacity', attribute: string) {
	await userEvent.click(setting(property).getByRole('button', { name: 'Selon un attribut' }))
	await userEvent.selectOptions(setting(property).getByRole('combobox'), attribute)
}

describe('LayerSettings, color by class', () => {
	it('one class per value, most frequent first, with its count', async () => {
		renderPanel(true)
		await openSettings()
		await byAttribute('color', 'type')
		const rows = within(screen.getByTestId('layer-color-classes')).getAllByRole('listitem')
		expect(rows.map((row) => row.textContent)).toEqual(['Citerne3', 'Poteau2', 'Bassin1'])
	})

	it('no class made automatically is red or blue', async () => {
		renderPanel(true)
		await openSettings()
		await byAttribute('color', 'type')
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		const color = savedRules()?.color as { classes: { color: string }[] }
		expect(color.classes).toHaveLength(3)
		for (const entry of color.classes) expect(['#dc2626', '#2563eb']).not.toContain(entry.color)
	})

	it('a color changed by hand survives « Recalculer »', async () => {
		renderPanel(true)
		await openSettings()
		await byAttribute('color', 'type')
		await userEvent.click(screen.getByRole('button', { name: 'Changer la couleur de « Poteau »' }))
		await userEvent.click(await screen.findByRole('button', { name: 'Couleur rouge' }))
		await userEvent.click(setting('color').getByRole('button', { name: 'Recalculer' }))
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		expect(savedRules()?.color).toMatchObject({
			mode: 'classes',
			attribute: 'type',
			classes: [{ value: 'Citerne' }, { value: 'Poteau', color: '#dc2626' }, { value: 'Bassin' }],
		})
	})
})

describe('LayerClassSetting on a Calque lié', () => {
	const i18n = createI18nInstance('fr')
	beforeAll(async () => {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	})

	it('classes from the known values, no count, and « Trop de valeurs » past the GDAL list', () => {
		const rule = colorClassRule('nom', ['A', 'B'], undefined)
		render(
			<I18nextProvider i18n={i18n}>
				<LayerClassSetting
					property="color"
					rule={rule}
					explicit
					canInherit={false}
					attributes={[
						{ key: 'nom', kind: 'text', values: ['A', 'B'], min: null, max: null, truncated: true },
					]}
					counts={() => null}
					numbers={linkNumberSource(null, [])}
					rebuild={() => null}
					fixed="#6d4bb0"
					onChange={vi.fn()}
					onFixedChange={vi.fn()}
					build={(attribute) => colorClassRule(attribute, ['A', 'B'], undefined)}
				>
					{null}
				</LayerClassSetting>
			</I18nextProvider>,
		)
		const rows = within(screen.getByTestId('layer-color-classes')).getAllByRole('listitem')
		expect(rows.map((row) => row.textContent)).toEqual(['A', 'B', 'Autres'])
		expect(screen.getByText('Trop de valeurs')).toBeTruthy()
	})
})

describe('LayerSettings, opacity by class', () => {
	it('is set apart from the color, which stays fixed', async () => {
		renderPanel(true)
		await openSettings()
		await byAttribute('opacity', 'etat')
		const input = screen.getByRole('spinbutton', { name: 'Opacité de « hors service »' })
		await userEvent.clear(input)
		await userEvent.type(input, '10')
		await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
		const rules = savedRules()
		expect(rules?.color).toBeUndefined()
		expect(rules?.opacity).toMatchObject({
			mode: 'classes',
			attribute: 'etat',
			classes: [
				{ value: 'ok', opacity: 20 },
				{ value: 'hors service', opacity: 10 },
			],
		})
	})
})
