import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { HelpHint } from './help-hint'

// Keyboard behavior of the "?" trigger, split from help-hint.test.tsx.
const i18n = createI18nInstance('fr')

const TITLE = 'Pourquoi ce réglage ?'
const BODY = 'Explication détaillée en trois phrases, conséquence comprise.'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	i18n.addResourceBundle(
		'fr',
		'translation',
		{ testHint: { title: TITLE, body: BODY } },
		true,
		true,
	)
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

describe('HelpHint keyboard', () => {
	// Opening on focus trapped the keyboard: Tab landed in the panel, and
	// Escape gave focus back to the "?", which reopened it. Focus alone opens nothing.
	it('does not open on keyboard focus, and Tab moves on to the next control', async () => {
		const user = userEvent.setup()
		render(
			withI18n(
				<>
					<HelpHint i18nKey="testHint" />
					<button type="button">Suivant</button>
				</>,
			),
		)

		await user.tab()
		expect(document.activeElement).toBe(screen.getByRole('button', { name: TITLE }))
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(screen.queryByText(BODY)).toBeNull()
		await user.tab()
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Suivant' }))
		expect(screen.queryByText(BODY)).toBeNull()
	})

	it.each(['{Enter}', ' '])(
		'opens with %s, and Escape closes it without reopening',
		async (key) => {
			const user = userEvent.setup()
			render(withI18n(<HelpHint i18nKey="testHint" />))
			const trigger = screen.getByRole('button', { name: TITLE })

			await user.tab()
			await user.keyboard(key)
			expect(await screen.findByText(BODY)).toBeTruthy()

			await user.keyboard('{Escape}')
			await waitFor(() => expect(screen.queryByText(BODY)).toBeNull())
			expect(document.activeElement).toBe(trigger)
			await new Promise((resolve) => setTimeout(resolve, 50))
			expect(screen.queryByText(BODY)).toBeNull()
		},
	)

	it('does not activate a clickable ancestor, by click or by keyboard', async () => {
		const user = userEvent.setup()
		const onClick = vi.fn()
		const onKeyDown = vi.fn()
		render(
			withI18n(
				<div onClick={onClick} onKeyDown={onKeyDown}>
					<HelpHint i18nKey="testHint" />
				</div>,
			),
		)

		await user.click(screen.getByRole('button', { name: TITLE }))
		await screen.findByText(BODY)
		await user.keyboard('{Escape}')
		await waitFor(() => expect(screen.queryByText(BODY)).toBeNull())
		await user.keyboard('{Enter}')
		await screen.findByText(BODY)
		expect(onClick).not.toHaveBeenCalled()
		expect(onKeyDown.mock.calls.map(([event]) => event.key)).not.toContain('Enter')
	})
})
