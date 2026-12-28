import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useSearch: () => ({}) }),
	useNavigate: () => vi.fn(),
}))
vi.mock('../operation-tab-link', () => import('../operation-tab-link-fake'))

import { sheetTabs } from './asset-sheet-tabs'
import { type TripView, tripDays } from './asset-sheet-trip-view'
import { AssetSheetTrips, type AssetSheetTripsProps } from './asset-sheet-trips'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

// 24 décembre, 15 h 41, heure locale (maquette 2203, captures 05 to 07).
const at = (hours: number, minutes: number) => new Date(2026, 11, 24, hours, minutes)
const NOW = at(15, 41)
const [TODAY] = tripDays(NOW, 1)
const LAVAL = { name: 'Citerne de Laval', lat: 44.65, lon: 5.45 }
const SALLIERES = { name: 'Citerne de Sallières', lat: 44.7, lon: 5.4 }

const DISPATCHED: TripView = {
	id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
	dispatched: true,
	startedAt: at(11, 14),
	endedAt: at(13, 32),
	destinationName: 'Citerne de Laval',
	distanceMeters: 8200,
	stops: [{ startedAt: at(12, 20), durationSeconds: 720, poiName: null, at: [5.42, 44.68] }],
	gaps: [],
	planned: { distanceMeters: 5700, durationSeconds: 94 * 60 },
}
const WANDERING: TripView = {
	id: at(13, 52).toISOString(),
	dispatched: false,
	startedAt: at(13, 52),
	endedAt: at(15, 8),
	destinationName: null,
	distanceMeters: 4700,
	stops: [],
	gaps: [{ startedAt: at(14, 21), endedAt: at(14, 34) }],
	planned: null,
}
const ONGOING: TripView = {
	...DISPATCHED,
	id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
	startedAt: at(15, 20),
	endedAt: null,
	destinationName: 'Fumée aperçue, bois de Laval',
	distanceMeters: 1100,
	stops: [],
	planned: { distanceMeters: 2000, durationSeconds: 33 * 60 },
}

function renderTrips(over: Partial<AssetSheetTripsProps>) {
	const props: AssetSheetTripsProps = {
		days: [{ day: TODAY as NonNullable<typeof TODAY>, trips: [], loading: false }],
		empty: false,
		now: NOW,
		canLoadDayBefore: false,
		onLoadDayBefore: vi.fn(),
		openId: null,
		openPath: [],
		onChoose: vi.fn(),
		showAll: false,
		onToggleShowAll: vi.fn(),
		places: [LAVAL, SALLIERES],
		currentAt: at(15, 41),
		replayOperationId: null,
		...over,
	}
	render(
		<I18nextProvider i18n={i18n}>
			<AssetSheetTrips {...props} />
		</I18nextProvider>,
	)
	return props
}

const withTrips = (trips: TripView[]) => [
	{ day: TODAY as NonNullable<typeof TODAY>, trips, loading: false },
]

describe('« Trajets » tab of a Moyen’s sheet', () => {
	it('capture 06, a Dépêche with a stop: departure, stop, arrival, planned and « Rejouer »', async () => {
		renderTrips({
			days: withTrips([ONGOING, WANDERING, DISPATCHED]),
			openId: DISPATCHED.id,
			openPath: [
				[
					[5.4, 44.7],
					[5.45, 44.65],
				],
			],
			replayOperationId: 'op-1',
		})
		expect(screen.getByRole('heading', { name: "Aujourd'hui" })).toBeTruthy()
		const card = screen
			.getAllByTestId('trip-card')
			.find((candidate) => within(candidate).queryByText('11:14 à 13:32')) as HTMLElement
		expect(within(card).getByText('8,2 km')).toBeTruthy()
		expect(within(card).getByText('2 h 18')).toBeTruthy()
		expect(within(card).getByText('Citerne de Sallières')).toBeTruthy()
		expect(within(card).getByText('Arrêt')).toBeTruthy()
		expect(within(card).getByText('12 min')).toBeTruthy()
		expect(within(card).getAllByText('Citerne de Laval')).toHaveLength(2)
		expect(within(card).getByText('Prévu : 5,7 km, 1 h 34')).toBeTruthy()
		const replay = within(card).getByRole('link', { name: 'Rejouer' })
		expect(replay.getAttribute('href')).toBe(`/operations/op-1/timeTravel?at=${+at(11, 14)}`)
	})

	it('capture 07, a Trajet without destination and a gap', () => {
		renderTrips({
			days: withTrips([WANDERING]),
			openId: WANDERING.id,
			openPath: [[[5.45, 44.65]], [[5.45, 44.65]]],
		})
		const card = screen.getByTestId('trip-card')
		expect(within(card).getByText('Sans destination')).toBeTruthy()
		expect(within(card).getByText('13:52 à 15:08')).toBeTruthy()
		expect(within(card).getByText('Sans position')).toBeTruthy()
		expect(within(card).getByText('13 min')).toBeTruthy()
		expect(within(card).queryByText(/Prévu/)).toBeNull()
		expect(within(card).queryByRole('button', { name: 'Rejouer' })).toBeNull()
	})

	it('capture 05, a Trajet in progress: « Depuis » and the current position', () => {
		renderTrips({ days: withTrips([ONGOING]), openId: ONGOING.id })
		const card = screen.getByTestId('trip-card')
		expect(within(card).getByText('Depuis 15:20')).toBeTruthy()
		expect(within(card).getByText('21 min')).toBeTruthy()
		expect(within(card).getByText('Position actuelle')).toBeTruthy()
		expect(within(card).getByText('Prévu : 2,0 km, 33 min')).toBeTruthy()
	})

	it('a click opens another Trajet, « Tout afficher » and « Jour précédent » call back', async () => {
		const props = renderTrips({
			days: withTrips([ONGOING, WANDERING]),
			openId: ONGOING.id,
			canLoadDayBefore: true,
		})
		const [, second] = screen.getAllByTestId('trip-card')
		await userEvent.click(within(second as HTMLElement).getByRole('button', { expanded: false }))
		expect(props.onChoose).toHaveBeenCalledWith(WANDERING.id)
		await userEvent.click(screen.getByRole('button', { name: 'Tout afficher sur la carte' }))
		expect(props.onToggleShowAll).toHaveBeenCalledOnce()
		await userEvent.click(screen.getByRole('button', { name: 'Jour précédent' }))
		expect(props.onLoadDayBefore).toHaveBeenCalledOnce()
	})

	it('no Trajet: « Aucun trajet » and nothing else', () => {
		renderTrips({ days: withTrips([]), empty: true })
		expect(screen.getByText('Aucun trajet')).toBeTruthy()
		expect(screen.queryByTestId('trip-card')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Tout afficher sur la carte' })).toBeNull()
	})

	it('the Observateur has no « Trajets » nor « Historique », a closed Operation no « Maintenant »', () => {
		expect(sheetTabs(false, true)).toEqual(['now'])
		expect(sheetTabs(false, false)).toEqual(['now', 'trips', 'history'])
		expect(sheetTabs(true, false)).toEqual(['trips', 'history'])
		expect(sheetTabs(true, true)).toEqual([])
	})
})
