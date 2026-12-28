import type { LabelRule, LayerAttribute } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { layer } from '@/lib/layer-tree/fixtures'

import { LayerLabelSetting, withLabelRule } from './layer-label-setting'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const attributes: LayerAttribute[] = [
	{ key: 'nom', kind: 'text', values: ['A'], min: null, max: null, truncated: false },
	{ key: 'capacite', kind: 'number', values: ['12'], min: 12, max: 12, truncated: false },
]

function renderSetting(props: {
	value: LabelRule | undefined
	linked?: boolean
	parentRule?: LabelRule
	onChange?: (value: LabelRule | undefined) => void
}) {
	const parent = {
		...layer('parent', null),
		styleRules: props.parentRule ? { label: props.parentRule } : null,
	}
	const child = layer('child', 'parent')
	const onChange = props.onChange ?? vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<LayerLabelSetting
				layer={child}
				tree={{ layers: [parent, child], features: [], sources: [] }}
				attributes={attributes}
				linked={props.linked ?? false}
				value={props.value}
				onChange={onChange}
			/>
		</I18nextProvider>,
	)
	return onChange
}

describe('LayerLabelSetting', () => {
	it('« Attribut » proposes the Objet name first, then the attributes with their nature', () => {
		const onChange = renderSetting({ value: undefined })
		fireEvent.click(screen.getByRole('button', { name: 'Attribut' }))
		expect(onChange).toHaveBeenCalledWith({ mode: 'name' })
	})

	it('lists the attributes and picks one', () => {
		const onChange = renderSetting({ value: { mode: 'name' } })
		const select = screen.getByRole('combobox', { name: 'Étiquette' })
		const options = [...select.querySelectorAll('option')].map((o) => o.textContent)
		expect(options).toEqual(["Nom de l'objet", 'nom · texte', 'capacite · nombre'])
		fireEvent.change(select, { target: { value: 'attr:capacite' } })
		expect(onChange).toHaveBeenCalledWith({ mode: 'attribute', attribute: 'capacite' })
	})

	it('shows what the parent sets while inherited, and « Suivre le parent » once set', () => {
		renderSetting({ value: undefined, parentRule: { mode: 'attribute', attribute: 'nom' } })
		expect((screen.getByRole('combobox', { name: 'Étiquette' }) as HTMLSelectElement).value).toBe(
			'attr:nom',
		)
		expect(screen.queryByRole('button', { name: 'Suivre le parent' })).toBeNull()
	})

	it('« Aucune » set on the sub-Calque can go back to the parent', () => {
		const onChange = renderSetting({ value: { mode: 'none' }, parentRule: { mode: 'name' } })
		expect(screen.getByRole('button', { name: 'Aucune' }).getAttribute('aria-pressed')).toBe('true')
		fireEvent.click(screen.getByRole('button', { name: 'Suivre le parent' }))
		expect(onChange).toHaveBeenCalledWith(undefined)
	})

	it('a Calque lié offers its attributes only', () => {
		const onChange = renderSetting({ value: undefined, linked: true })
		fireEvent.click(screen.getByRole('button', { name: 'Attribut' }))
		expect(onChange).toHaveBeenCalledWith({ mode: 'attribute', attribute: 'nom' })
	})
})

describe('withLabelRule', () => {
	it('sets or removes the label, keeps nothing empty', () => {
		expect(withLabelRule(null, { mode: 'name' })).toEqual({ label: { mode: 'name' } })
		expect(withLabelRule({ label: { mode: 'name' } }, undefined)).toBeNull()
		expect(withLabelRule({ label: { mode: 'name' } }, { mode: 'none' })).toEqual({
			label: { mode: 'none' },
		})
	})
})
