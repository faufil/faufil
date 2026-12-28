import { createI18nInstance } from '@faufil/i18n'
import { cleanup, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ParametresNav } from './parametres-nav'

vi.mock('@tanstack/react-router', () => ({
	// A plain <a> with the resolved path, as the router renders it.
	Link: ({
		to,
		params,
		search: _search,
		...props
	}: { to: string; params: { operationId: string }; search: unknown }) => (
		<a href={to.replace('$operationId', params.operationId)} {...props} />
	),
	useLocation: ({ select }: { select: (l: { pathname: string }) => unknown }) =>
		select({ pathname: '/operations/op-1/parametres/zone' }),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(cleanup)

function renderNav(props: Partial<Parameters<typeof ParametresNav>[0]> = {}) {
	render(
		<I18nextProvider i18n={i18n}>
			<ParametresNav operationId="op-1" {...props} />
		</I18nextProvider>,
	)
	return screen.getAllByRole('link').map((link) => link.textContent)
}

describe('ParametresNav', () => {
	it('lists the entries in menu order, with the active one from the route', () => {
		expect(renderNav()).toEqual([
			'Vue d’ensemble',
			'Général',
			'Zone et itinéraires',
			'Participants',
			'Moyens et équipes',
			'Autorisations',
			'SOS et solo',
			'Types de moyens',
			'Types de POI',
			'Types de zones',
		])
		expect(
			screen.getByRole('link', { name: 'Zone et itinéraires' }).getAttribute('aria-current'),
		).toBe('page')
		expect(screen.getByRole('link', { name: 'Général' }).getAttribute('aria-current')).toBeNull()
		expect(screen.queryByText('Exercice')).toBeNull()
	})

	it('links each entry to its own address, so it opens in a new tab', () => {
		renderNav()
		expect(screen.getByRole('link', { name: 'Zone et itinéraires' }).getAttribute('href')).toBe(
			'/operations/op-1/parametres/zone',
		)
	})

	it('adds Faux moyens under Exercice when asked to', () => {
		expect(renderNav({ showFauxMoyens: true })).toContain('Faux moyens')
		expect(screen.getByText('Exercice')).toBeTruthy()
	})

	it('shows a counter next to the entries that have one', () => {
		expect(renderNav({ counts: { participants: 14, 'types-poi': 0 } })).toEqual(
			expect.arrayContaining(['Participants14', 'Types de POI0']),
		)
	})
})
