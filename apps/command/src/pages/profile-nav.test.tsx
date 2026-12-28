import { createI18nInstance } from '@faufil/i18n'
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AccountNav } from './profile-nav'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderNav() {
	const section = document.createElement('section')
	section.id = 'connexion'
	section.scrollIntoView = vi.fn()
	document.body.append(section)
	render(
		<I18nextProvider i18n={i18n}>
			<AccountNav />
		</I18nextProvider>,
	)
	return { section, link: screen.getByRole('link', { name: 'Connexion' }) }
}

function click(link: HTMLElement, modifier: Partial<MouseEventInit> = {}) {
	const event = createEvent.click(link, modifier)
	fireEvent(link, event)
	return event
}

// The summary of « Mon compte »: a plain click scrolls softly, a click with a
// modifier is left to the browser (Cmd + clic opens a new browser tab).
describe('AccountNav', () => {
	it('scrolls to the section on a plain click', () => {
		const { section, link } = renderNav()
		expect(link.getAttribute('href')).toBe('#connexion')
		expect(click(link).defaultPrevented).toBe(true)
		expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
		section.remove()
	})

	it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }])(
		'leaves a click with %o to the browser',
		(modifier) => {
			const { section, link } = renderNav()
			const event = click(link, modifier)
			expect(event.defaultPrevented).toBe(false)
			expect(section.scrollIntoView).not.toHaveBeenCalled()
			section.remove()
		},
	)
})
