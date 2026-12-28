import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { HelpHint } from './help-hint'

const i18n = createI18nInstance('fr')

const TITLE = 'Pourquoi ce réglage ?'
const BODY = 'Explication détaillée en trois phrases, conséquence comprise.'
const GLOSSARY_TITLE = 'Un terme du glossaire'
const GLOSSARY_BODY = 'Sa définition, reprise telle quelle depuis le glossaire.'

beforeAll(async () => {
	// Deliberately outside the `isInitialized` early-return below: createI18nInstance()'s
	// resources are inline, so init can already be synchronously done by the time this
	// hook runs — an early `return` here would skip registering the fixture bundle.
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	// A standalone fixture key, isolated from any real feature namespace. Loaded via
	// addResourceBundle rather than a hardcoded string in the component under test,
	// so the "reads from the locale" assertions below still hold.
	i18n.addResourceBundle(
		'fr',
		'translation',
		{ testHint: { title: TITLE, body: BODY } },
		true,
		true,
	)
	// A standalone glossary fixture, isolated the same way as `testHint` above —
	// exercises the `term` path without depending on a real glossary
	// entry's wording.
	i18n.addResourceBundle(
		'fr',
		'translation',
		{ glossary: { testTerm: { term: GLOSSARY_TITLE, body: GLOSSARY_BODY } } },
		true,
		true,
	)
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

describe('HelpHint', () => {
	it('renders a button carrying the translated title as its aria-label', () => {
		render(withI18n(<HelpHint i18nKey="testHint" />))
		expect(screen.getByRole('button', { name: TITLE })).toBeTruthy()
	})

	it('opens the body, pulled from the locale, on click — closed until then', async () => {
		const user = userEvent.setup()
		render(withI18n(<HelpHint i18nKey="testHint" />))

		expect(screen.queryByText(BODY)).toBeNull()
		await user.click(screen.getByRole('button', { name: TITLE }))
		expect(await screen.findByText(BODY)).toBeTruthy()
	})

	it('is a real <button type="button">, not a clickable <div>', () => {
		render(withI18n(<HelpHint i18nKey="testHint" />))
		const trigger = screen.getByRole('button', { name: TITLE })
		expect(trigger.tagName).toBe('BUTTON')
		expect(trigger.getAttribute('type')).toBe('button')
	})

	// The old hover trigger is gone: a mere
	// pointer passage must never surface a definition anymore.
	it('does not open on hover', async () => {
		const user = userEvent.setup()
		render(withI18n(<HelpHint i18nKey="testHint" />))

		await user.hover(screen.getByRole('button', { name: TITLE }))
		await new Promise((resolve) => setTimeout(resolve, 250))
		expect(screen.queryByText(BODY)).toBeNull()
	})

	// The `term` prop, for a "?" trigger over a glossary definition (e.g. a
	// panel title never spelling the term out). It shares the container and the trigger
	// (click, Enter, Space) of the `i18nKey` path above — only the content source
	// (`glossary.<term>` vs `<i18nKey>`) differs.
	it('reads glossary.<term> instead of a feature key when given `term`', async () => {
		const user = userEvent.setup()
		render(withI18n(<HelpHint term="testTerm" />))

		const trigger = screen.getByRole('button', { name: GLOSSARY_TITLE })
		expect(screen.queryByText(GLOSSARY_BODY)).toBeNull()
		await user.click(trigger)
		expect(await screen.findByText(GLOSSARY_BODY)).toBeTruthy()
	})

	// "En savoir plus", only when HELP_LEARN_MORE_URL actually names a
	// page for this term/key; `testTerm`/`testHint` name none, so no link.
	describe('"En savoir plus" link', () => {
		it('renders no link for a term with no docs page yet', async () => {
			const user = userEvent.setup()
			render(withI18n(<HelpHint term="testTerm" />))
			await user.click(screen.getByRole('button', { name: GLOSSARY_TITLE }))
			await screen.findByText(GLOSSARY_BODY)
			expect(screen.queryByRole('link')).toBeNull()
		})

		it('opens the mapped docs page in a new tab for a term HELP_LEARN_MORE_URL covers', async () => {
			const user = userEvent.setup()
			render(withI18n(<HelpHint term="zone-interdite" />))
			await user.click(screen.getByRole('button'))
			const link = await screen.findByRole('link')
			expect(link.getAttribute('href')).toBe('https://docs.faufil.org/carte/zones#à-quoi-ça-sert')
			expect(link.getAttribute('target')).toBe('_blank')
			expect(link.getAttribute('rel')).toBe('noreferrer')
		})
	})
})
