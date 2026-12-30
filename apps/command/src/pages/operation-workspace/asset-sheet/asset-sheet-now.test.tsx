import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../operation-tab-link', () => import('../operation-tab-link-fake'))
import { AssetSheetNow } from './asset-sheet-now'
import type { AssetSheetNowActions, AssetSheetNowData } from './asset-sheet-types'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

// 25 décembre, 15 h 35, heure locale : every capture of maquette 2203 is read at that time.
const NOW = new Date(2026, 11, 25, 15, 35)
const at = (hours: number, minutes: number, seconds = 0) =>
	new Date(2026, 11, 25, hours, minutes, seconds)
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

const EMPTY: AssetSheetNowData = {
	now: NOW,
	statusCode: 'available',
	alarm: null,
	checkIn: null,
	position: null,
	destination: null,
	soloOuting: null,
	tourStops: [],
	crew: [],
	lastMessage: null,
	lastTrip: null,
}

const NO_ACTIONS: AssetSheetNowActions = {
	onAcknowledgeAlert: null,
	dispatchToAlarm: null,
	onEndSoloOuting: null,
	onSendToNextPoint: null,
	routingLink: null,
	onPlaceOnMap: null,
	assignPerson: null,
	onReply: null,
}

const POSITION = {
	lat: 44.716843,
	lon: 5.437281,
	accuracy: 6,
	speed: 0.84,
	capturedAt: new Date(NOW.getTime() - 8_000),
}

const MEMBER = { userId: 'u1', name: 'Marion Peyre', image: null, since: at(11, 6), battery: 77 }

function renderNow(data: Partial<AssetSheetNowData>, actions: Partial<AssetSheetNowActions> = {}) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AssetSheetNow data={{ ...EMPTY, ...data }} actions={{ ...NO_ACTIONS, ...actions }} />
		</I18nextProvider>,
	)
}

const section = (name: string) => screen.getByRole('region', { name })

describe('AssetSheetNow (maquette 2203)', () => {
	it('capture 03, en route: destination, arrival, departure, position and crew', () => {
		renderNow({
			statusCode: 'en_route',
			position: POSITION,
			destination: {
				name: 'Fumée aperçue, bois de Laval',
				distanceMeters: 920,
				durationSeconds: 21 * 60,
				approximate: false,
				progress: 0.4,
				startedAt: at(15, 20),
				acknowledgedAt: at(15, 21),
				arrivedAt: null,
			},
			crew: [MEMBER, { ...MEMBER, userId: 'u2', name: 'Joël Grange', battery: 64 }],
		})
		const destination = section('Destination')
		expect(within(destination).getByText('Fumée aperçue, bois de Laval')).toBeTruthy()
		expect(within(destination).getByText('Arrivée vers 15:56, reste 920 m')).toBeTruthy()
		expect(within(destination).getByText("Départ à 15:20, vu par l'équipage à 15:21")).toBeTruthy()
		const position = section('Position')
		expect(within(position).getByText('il y a 8 s')).toBeTruthy()
		expect(within(position).getByText('6 m')).toBeTruthy()
		expect(within(position).getByText('3 km/h')).toBeTruthy()
		expect(within(position).getByText('44.71684, 5.43728')).toBeTruthy()
		expect(within(section('Équipage')).getAllByText('À bord depuis 11:06')).toHaveLength(2)
		expect(screen.queryByRole('alert')).toBeNull()
	})

	it('capture 10, Sortie en solo then last Trajet', async () => {
		const onEndSoloOuting = vi.fn()
		renderNow(
			{
				position: POSITION,
				soloOuting: {
					nextCheckInDueAt: new Date(NOW.getTime() + 16 * 60_000),
					lastCheckInAt: at(15, 27),
					plannedEndAt: at(16, 55),
				},
				lastTrip: {
					destinationName: 'Chute de pierres',
					startedAt: at(12, 58),
					endedAt: at(13, 43),
					distanceMeters: 1_900,
				},
			},
			{ onEndSoloOuting },
		)
		const solo = section('Sortie en solo')
		expect(within(solo).getByText('dans 16 min')).toBeTruthy()
		expect(within(solo).getByText('15:27')).toBeTruthy()
		expect(within(solo).getByText('16:55')).toBeTruthy()
		await userEvent.click(within(solo).getByRole('button', { name: 'Terminer' }))
		expect(onEndSoloOuting).toHaveBeenCalledOnce()
		const trip = section('Dernier trajet')
		expect(within(trip).getByText('12:58 à 13:43')).toBeTruthy()
		expect(within(trip).getByText('1,9 km')).toBeTruthy()
		expect(within(trip).getByText('45 min')).toBeTruthy()
	})

	it('capture 11, on site with a Tournée: next points and « Envoyer au point suivant »', async () => {
		const onSendToNextPoint = vi.fn()
		renderNow(
			{
				statusCode: 'active',
				position: { ...POSITION, speed: 0 },
				destination: {
					name: 'Citerne de Sallières',
					distanceMeters: 0,
					durationSeconds: null,
					approximate: false,
					progress: 1,
					startedAt: at(15, 22),
					acknowledgedAt: null,
					arrivedAt: at(15, 23),
				},
				tourStops: [
					{ id: 's1', name: 'Citerne de Laval' },
					{ id: 's2', name: 'Citerne de Romeyer' },
				],
			},
			{ onSendToNextPoint, routingLink: { operationId: 'op-1', tab: 'routing' } },
		)
		const onSite = section('Sur place')
		expect(within(onSite).getByText('Citerne de Sallières')).toBeTruthy()
		expect(within(onSite).getByText('Arrivée à 15:23, il y a 12 min')).toBeTruthy()
		const next = section('Points suivants')
		expect(
			within(next)
				.getAllByRole('listitem')
				.map((item) => item.textContent),
		).toEqual(['Citerne de Laval', 'Citerne de Romeyer'])
		const routing = within(next).getByRole('link', { name: 'Voir le routage' })
		expect(routing.getAttribute('href')).toBe('/operations/op-1/routing')
		await userEvent.click(within(next).getByRole('button', { name: 'Envoyer au point suivant' }))
		expect(onSendToNextPoint).toHaveBeenCalledOnce()
		expect(within(section('Position')).getByText("à l'arrêt")).toBeTruthy()
	})

	it('capture 12, no recent position: amber warning first, with the lowest battery', () => {
		renderNow({
			position: { ...POSITION, capturedAt: minutesAgo(42) },
			crew: [{ ...MEMBER, battery: 6 }],
		})
		const warning = screen.getByRole('alert')
		expect(warning.textContent).toContain('Sans position depuis 42 min')
		expect(warning.textContent).toContain('Dernière position à 14:53, batterie à 6 %')
		expect(within(section('Position')).getByText('il y a 42 min')).toBeTruthy()
	})

	it('capture 13, missed check-in: red Alerte with its gestures, no next check-in', async () => {
		const onAcknowledgeAlert = vi.fn()
		renderNow(
			{
				alarm: { cause: 'check_in_missed', openedAt: minutesAgo(7) },
				checkIn: { dueAt: at(15, 29), graceMinutes: 5 },
				position: { ...POSITION, capturedAt: minutesAgo(9) },
				soloOuting: {
					nextCheckInDueAt: at(15, 29),
					lastCheckInAt: at(14, 59),
					plannedEndAt: at(17, 0),
				},
			},
			{ onAcknowledgeAlert, dispatchToAlarm: <button type="button">Dépêcher un Moyen</button> },
		)
		const alarm = screen.getByRole('alert')
		expect(alarm.textContent).toContain('Check-in manqué depuis 7 min')
		expect(alarm.textContent).toContain("Attendu à 15:29, délai de grâce jusqu'à 15:34")
		expect(within(alarm).getByRole('button', { name: 'Dépêcher un Moyen' })).toBeTruthy()
		await userEvent.click(within(alarm).getByRole('button', { name: 'Prendre en charge' }))
		expect(onAcknowledgeAlert).toHaveBeenCalledOnce()
		expect(within(section('Sortie en solo')).queryByText('Prochain check-in')).toBeNull()
	})

	it('capture 14, Pause: says so, and keeps only the last position before it', () => {
		renderNow({
			statusCode: 'unavailable',
			position: { ...POSITION, capturedAt: at(15, 5) },
			crew: [MEMBER],
		})
		const pause = screen.getByRole('alert')
		expect(pause.textContent).toContain('En pause')
		expect(pause.textContent).toContain('Positions non enregistrées')
		const position = section('Position')
		expect(within(position).getByText('Dernière avant la pause')).toBeTruthy()
		expect(within(position).getByText('15:05')).toBeTruthy()
		expect(within(position).queryByText('Reçue')).toBeNull()
	})

	it('capture 15, neither position nor crew: offers to place it and to assign someone', async () => {
		const onPlaceOnMap = vi.fn()
		renderNow({}, { onPlaceOnMap, assignPerson: (trigger) => trigger })
		const position = section('Position')
		expect(within(position).getByText('Aucune position reçue')).toBeTruthy()
		await userEvent.click(within(position).getByRole('button', { name: 'Placer sur la carte' }))
		expect(onPlaceOnMap).toHaveBeenCalledOnce()
		const crew = section('Équipage')
		expect(within(crew).getByText('Sans utilisateur')).toBeTruthy()
		expect(within(crew).getByRole('button', { name: 'Affecter une personne' })).toBeTruthy()
		expect(screen.queryByRole('region', { name: 'Dernier trajet' })).toBeNull()
		expect(screen.queryByRole('region', { name: 'Dernier message' })).toBeNull()
	})

	it('shows the last message, with « Répondre » only for whoever may write', () => {
		const lastMessage = {
			text: "On sent la fumée, pas de flammes visibles d'ici.",
			authorName: 'Joël Grange',
			at: at(15, 32),
		}
		const { unmount } = renderNow({ lastMessage }, { onReply: vi.fn() })
		const message = section('Dernier message')
		expect(within(message).getByText('Joël Grange, 15:32')).toBeTruthy()
		expect(within(message).getByRole('button', { name: 'Répondre' })).toBeTruthy()
		unmount()
		renderNow({ lastMessage })
		expect(within(section('Dernier message')).queryByRole('button')).toBeNull()
	})

	it('an Observateur, given no gesture, gets no action button', () => {
		renderNow({
			alarm: { cause: 'sos', openedAt: minutesAgo(2) },
			position: POSITION,
			soloOuting: { nextCheckInDueAt: at(15, 50), lastCheckInAt: null, plannedEndAt: at(17, 0) },
			tourStops: [{ id: 's1', name: 'Citerne de Laval' }],
			lastMessage: { text: 'Reçu.', authorName: 'Joël Grange', at: at(15, 32) },
		})
		const buttons = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
		// Copying the coordinates is a read, not an action on the Moyen.
		expect(buttons).toEqual(['Copier les coordonnées'])
	})
})
