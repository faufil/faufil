import type { AssetSheetEvent } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import { AssetSheetHistory, type AssetSheetHistoryProps } from './asset-sheet-history'
import { bandLayout } from './asset-sheet-history-view'
import { tripDays } from './asset-sheet-trip-view'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

// 24 décembre, heure locale (maquette 2203, capture 08).
const at = (hours: number, minutes: number, day = 24) => new Date(2026, 11, day, hours, minutes)
const NOW = at(15, 41)
const [TODAY] = tripDays(NOW, 1)
const LAVAL = {
	kind: 'poi' as const,
	id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
	name: 'Citerne de Laval',
}
const DISPATCH = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'
const ALERT = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'
const SOLO = '6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b'
const available = { statusId: null, code: 'available', label: null }

const message: AssetSheetEvent = {
	id: 'm:1',
	at: at(15, 32),
	kind: 'message',
	code: 'MESSAGE',
	messageId: '3d6f0a8e-0f0a-4b8e-9c3e-1a2b3c4d5e6f',
	authorName: 'Joël Grange',
	text: 'On sent la fumée, pas de flammes visibles d’ici.',
	urgent: false,
}
const arrived: AssetSheetEvent = {
	id: 'da:1',
	at: at(13, 32),
	kind: 'dispatch',
	code: 'DISPATCH_ARRIVED',
	dispatchId: DISPATCH,
	destination: LAVAL,
	actorName: null,
}

function setup(overrides: Partial<AssetSheetHistoryProps> = {}) {
	const props: AssetSheetHistoryProps = {
		band: null,
		colorOf: () => '#15803d',
		filter: 'all',
		onFilter: vi.fn(),
		events: [message, arrived],
		state: 'ready',
		hasMore: false,
		onLoadMore: vi.fn(),
		now: NOW,
		selectedId: null,
		onSelect: vi.fn(),
		onOpenThread: vi.fn(),
		...overrides,
	}
	render(
		<I18nextProvider i18n={i18n}>
			<AssetSheetHistory {...props} />
		</I18nextProvider>,
	)
	return props
}

const rows = () => screen.getAllByTestId('history-event')

describe('AssetSheetHistory, one line per kind of event', () => {
	const cases: [string, AssetSheetEvent, string, string | null][] = [
		[
			'a Dépêche sent',
			{ ...arrived, id: 'ds:1', code: 'DISPATCH_SENT', actorName: 'Claire Vernet' },
			'Envoi vers Citerne de Laval',
			'Claire Vernet',
		],
		[
			'a Dépêche seen',
			{ ...arrived, id: 'dv:1', code: 'DISPATCH_SEEN' },
			"Destination vue par l'équipage",
			null,
		],
		['an arrival', arrived, 'Arrivée à Citerne de Laval', null],
		[
			'a Dépêche ended, its destination gone',
			{
				...arrived,
				id: 'dc:1',
				code: 'DISPATCH_CANCELLED',
				destination: null,
				actorName: 'Claire Vernet',
			},
			"Fin de l'envoi",
			'Claire Vernet',
		],
		[
			'a status',
			{
				id: 's:1',
				at: at(13, 50),
				kind: 'status',
				code: 'STATUS_CHANGED',
				status: available,
				actorName: 'Marion Peyre',
			},
			'Statut : Disponible',
			'Marion Peyre',
		],
		[
			'positions again',
			{ id: 'r:1', at: at(14, 34), kind: 'status', code: 'POSITIONS_RESUMED', lostAt: at(14, 21) },
			'Positions de nouveau reçues',
			'Après 13 min',
		],
		['a message', message, 'Joël Grange', '« On sent la fumée, pas de flammes visibles d’ici. »'],
		[
			'two people on board',
			{
				id: 'ca:1',
				at: at(11, 6),
				kind: 'crew',
				code: 'CREW_ARRIVED',
				people: [
					{ userId: 'u1', name: 'Marion Peyre' },
					{ userId: 'u2', name: 'Joël Grange' },
				],
			},
			'Marion Peyre et Joël Grange à bord',
			null,
		],
		[
			'someone leaving',
			{
				id: 'cl:1',
				at: at(14, 0),
				kind: 'crew',
				code: 'CREW_LEFT',
				userId: 'u1',
				name: 'Marion Peyre',
			},
			"Marion Peyre n'est plus à bord",
			null,
		],
		[
			'the creation',
			{
				id: 'o:1',
				at: at(11, 2),
				kind: 'other',
				code: 'ASSET_CREATED',
				actorName: 'Claire Vernet',
			},
			'Création du moyen',
			'Claire Vernet',
		],
		[
			'a change of team',
			{
				id: 'o:2',
				at: at(11, 3),
				kind: 'other',
				code: 'ASSET_TEAM_CHANGED',
				actorName: 'Claire Vernet',
			},
			"Changement d'équipe",
			'Claire Vernet',
		],
		[
			'an Alerte raised',
			{
				id: 'a:1',
				at: at(14, 5),
				kind: 'other',
				code: 'ALERT_RAISED',
				alertId: ALERT,
				cause: 'sos',
				personName: 'Joël Grange',
			},
			'Alerte : SOS',
			'Joël Grange',
		],
		[
			'an Alerte closed',
			{
				id: 'a:2',
				at: at(14, 9),
				kind: 'other',
				code: 'ALERT_CLOSED',
				alertId: ALERT,
				cause: 'check_in_missed',
				personName: 'Joël Grange',
			},
			'Alerte close : Check-in manqué',
			'Joël Grange',
		],
		[
			'a Sortie en solo started',
			{
				id: 'so:1',
				at: at(9, 0),
				kind: 'other',
				code: 'SOLO_OUTING_STARTED',
				soloOutingId: SOLO,
				personName: 'Bastien Oller',
			},
			'Début de la Sortie en solo',
			'Bastien Oller',
		],
		[
			'a Sortie en solo ended',
			{
				id: 'so:2',
				at: at(10, 0),
				kind: 'other',
				code: 'SOLO_OUTING_ENDED',
				soloOutingId: SOLO,
				personName: 'Bastien Oller',
			},
			'Fin de la Sortie en solo',
			'Bastien Oller',
		],
	]

	it.each(cases)('writes %s', (_, event, title, detail) => {
		setup({ events: [event] })
		const [row] = rows()
		expect(row?.textContent).toContain(title)
		if (detail) expect(row?.textContent).toContain(detail)
		expect(row?.textContent).toContain(
			new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit' }).format(event.at),
		)
	})

	it('keeps the line of a person removed from the Operation, without an author', () => {
		setup({
			events: [
				{ ...message, authorName: null },
				{ ...arrived, id: 'ds:2', code: 'DISPATCH_SENT', actorName: null },
				{
					id: 'ca:2',
					at: at(11, 6),
					kind: 'crew',
					code: 'CREW_ARRIVED',
					people: [{ userId: null, name: null }],
				},
			],
		})
		const [first, second, third] = rows()
		expect(first?.textContent).toContain('Message')
		expect(second?.textContent).toContain('Envoi vers Citerne de Laval')
		expect(within(second as HTMLElement).queryByText('Claire Vernet')).toBeNull()
		expect(third?.textContent).toContain('Une personne à bord')
	})
})

describe('AssetSheetHistory', () => {
	it('says « Rien à afficher » when a filter has no event', () => {
		setup({ events: [], filter: 'crew' })
		expect(screen.getByText('Rien à afficher')).toBeTruthy()
		expect(screen.queryAllByTestId('history-event')).toHaveLength(0)
	})

	it('titles each day', () => {
		setup({ events: [message, { ...arrived, at: at(18, 0, 23) }] })
		expect(screen.getByRole('heading', { name: "Aujourd'hui" })).toBeTruthy()
		expect(screen.getByRole('heading', { name: '23 décembre' })).toBeTruthy()
	})

	it("chooses a line, and opens a message's fil by its link only", async () => {
		const props = setup()
		await userEvent.click(screen.getByText('Arrivée à Citerne de Laval'))
		expect(props.onSelect).toHaveBeenCalledWith(arrived)
		await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le fil' }))
		expect(props.onOpenThread).toHaveBeenCalledOnce()
		expect(props.onSelect).toHaveBeenCalledOnce()
	})

	it('shows the chosen line as pressed', () => {
		setup({ selectedId: arrived.id })
		const pressed = screen.getByRole('button', { pressed: true, name: /Arrivée/ })
		expect(pressed).toBeTruthy()
	})

	it('offers one filter at a time', async () => {
		const props = setup({ filter: 'status' })
		expect(screen.getByRole('button', { name: 'Statuts', pressed: true })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Tout', pressed: false })).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Messages' }))
		expect(props.onFilter).toHaveBeenCalledWith('message')
	})

	it('names each status of the band, with its hours, and reaches it with the keyboard', async () => {
		const band = bandLayout(
			[
				{ status: available, startedAt: at(11, 0), endedAt: at(11, 14) },
				{
					status: { statusId: null, code: 'en_route', label: null },
					startedAt: at(11, 14),
					endedAt: null,
				},
			],
			TODAY as { since: Date; until: Date },
			NOW,
		)
		setup({ band })
		const list = screen.getByRole('list', { name: 'Statuts depuis 11:00' })
		const segments = within(list).getAllByRole('button')
		expect(segments.map((segment) => segment.getAttribute('aria-label'))).toEqual([
			'Disponible, 11:00 à 11:14',
			'En route, 11:14 à 15:41',
		])
		await userEvent.tab()
		expect(document.activeElement).toBe(segments[0])
		await userEvent.tab()
		expect(document.activeElement).toBe(segments[1])
	})

	it('walks the filters and the lines with the keyboard', async () => {
		const props = setup()
		for (let k = 0; k < 5; k++) await userEvent.tab()
		expect(document.activeElement?.textContent).toBe('Équipage')
		await userEvent.tab()
		expect(document.activeElement?.textContent).toContain('Joël Grange')
		await userEvent.tab()
		expect(document.activeElement?.textContent).toBe('Ouvrir le fil')
		await userEvent.tab()
		await userEvent.keyboard('{Enter}')
		expect(props.onSelect).toHaveBeenCalledWith(arrived)
	})

	it('loads the next page from its button', async () => {
		const props = setup({ hasMore: true })
		await userEvent.click(screen.getByRole('button', { name: 'Charger la suite' }))
		expect(props.onLoadMore).toHaveBeenCalled()
	})
})
