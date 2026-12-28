import type { IconName } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const { I18nextProvider } = await import('react-i18next')
const { IconPicker } = await import('./icon-picker')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function openPicker(value: IconName = 'Truck') {
	const onChange = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<IconPicker value={value} onChange={onChange} />
		</I18nextProvider>,
	)
	fireEvent.click(screen.getByRole('button', { name: i18n.t(`iconPicker.names.${value}`) }))
	return { onChange, search: screen.getByRole('textbox', { name: 'Rechercher une icône' }) }
}

describe('IconPicker', () => {
	it('opens on the search field, icons grouped by theme, the chosen one marked', () => {
		const { search } = openPicker('LifeBuoy')
		expect(document.activeElement).toBe(search)
		expect(screen.getByRole('heading', { name: 'Secours' })).toBeTruthy()
		expect(screen.getByRole('heading', { name: 'Symboles' })).toBeTruthy()
		const chosen = screen.getByRole('button', { name: 'Bouée', pressed: true })
		expect(chosen.tabIndex).toBe(0)
		expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
	})

	it('names each icon in the interface language', () => {
		openPicker()
		expect(screen.getByRole('button', { name: 'Hélicoptère' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Helicopter' })).toBeNull()
	})

	it('filters on a synonym and drops the theme titles', () => {
		const { search } = openPicker()
		fireEvent.change(search, { target: { value: 'zodiac' } })
		expect(screen.getByRole('button', { name: 'Bateau pneumatique' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Hélicoptère' })).toBeNull()
		expect(screen.queryByRole('heading')).toBeNull()
	})

	it('says when nothing matches', () => {
		const { search } = openPicker()
		fireEvent.change(search, { target: { value: 'xyzzy' } })
		expect(screen.getByRole('status').textContent).toBe('Aucune icône pour « xyzzy »')
	})

	it('chooses with the keyboard and closes', () => {
		const { search, onChange } = openPicker()
		fireEvent.change(search, { target: { value: 'poids lourd' } })
		fireEvent.keyDown(search, { key: 'ArrowDown' })
		expect(document.activeElement?.getAttribute('aria-label')).toBe('Poids lourd')
		fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' })
		expect(document.activeElement).toBe(search)
		fireEvent.keyDown(search, { key: 'Enter' })
		expect(onChange).toHaveBeenCalledWith('HeavyTruck')
		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('moves between icons with the arrows', () => {
		const { search } = openPicker()
		fireEvent.keyDown(search, { key: 'ArrowDown' })
		const first = document.activeElement as Element
		fireEvent.keyDown(first, { key: 'ArrowRight' })
		expect(document.activeElement).not.toBe(first)
		expect(document.activeElement?.getAttribute('data-index')).toBe('1')
	})
})
