import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'

import { AssetSheetNow } from './asset-sheet-now'
import { destinationPoiType } from './asset-sheet-pause-destination'
import type { AssetSheetNowActions, AssetSheetNowData } from './asset-sheet-types'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

// Maquette 2203, captures 03 (Destination) and 14 (Pause), read at 15 h 35.
const NOW = new Date(2026, 11, 25, 15, 35)
const at = (hours: number, minutes: number) => new Date(2026, 11, 25, hours, minutes)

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

const FIRE = { name: 'Départ de feu', icon: 'Flame' as const, color: '#dc2626' }

const DESTINATION: NonNullable<AssetSheetNowData['destination']> = {
	name: 'Fumée aperçue, bois de Laval',
	distanceMeters: 920,
	durationSeconds: 21 * 60,
	approximate: false,
	progress: 0.4,
	startedAt: at(15, 20),
	acknowledgedAt: at(15, 21),
	arrivedAt: null,
	poiType: FIRE,
}

function renderNow(data: Partial<AssetSheetNowData>) {
	return render(
		<I18nextProvider i18n={i18n}>
			<AssetSheetNow data={{ ...EMPTY, ...data }} actions={NO_ACTIONS} />
		</I18nextProvider>,
	)
}

const section = (name: string) => screen.getByRole('region', { name })

describe('Pause start', () => {
	it('capture 14: « En pause depuis 15:05 » when the Journal knows the start', () => {
		renderNow({ statusCode: 'unavailable', pausedSince: at(15, 5) })
		const pause = screen.getByRole('alert')
		expect(within(pause).getByText('En pause depuis 15:05')).toBeTruthy()
		expect(pause.textContent).toContain('Positions non enregistrées')
	})

	it('« En pause » alone when the start is unknown, or not read yet', () => {
		for (const pausedSince of [null, undefined]) {
			const { unmount } = renderNow({ statusCode: 'unavailable', pausedSince })
			const pause = screen.getByRole('alert')
			expect(within(pause).getByText('En pause')).toBeTruthy()
			expect(pause.textContent).not.toContain('depuis')
			unmount()
		}
	})

	it('in English: « Paused since 3:05 PM » or the 24-hour clock of the locale', async () => {
		const en = createI18nInstance('en')
		if (!en.isInitialized) {
			await new Promise<void>((resolve) => en.on('initialized', () => resolve()))
		}
		render(
			<I18nextProvider i18n={en}>
				<AssetSheetNow
					data={{ ...EMPTY, statusCode: 'unavailable', pausedSince: at(15, 5) }}
					actions={NO_ACTIONS}
				/>
			</I18nextProvider>,
		)
		expect(screen.getByRole('alert').textContent).toMatch(/Paused since (3:05 PM|15:05)/)
	})
})

describe('POI Type icon of the destination', () => {
	it('capture 03: the Type icon beside the name of the destination', () => {
		renderNow({ statusCode: 'en_route', destination: DESTINATION })
		const destination = section('Destination')
		expect(within(destination).getByRole('img', { name: 'Départ de feu' })).toBeTruthy()
		expect(within(destination).getByText('Fumée aperçue, bois de Laval')).toBeTruthy()
		expect(within(destination).getByText('Arrivée vers 15:56, reste 920 m')).toBeTruthy()
	})

	it('on site too', () => {
		renderNow({ statusCode: 'active', destination: { ...DESTINATION, arrivedAt: at(15, 23) } })
		expect(within(section('Sur place')).getByRole('img', { name: 'Départ de feu' })).toBeTruthy()
	})

	it('nothing when the destination is not a POI', () => {
		renderNow({
			statusCode: 'en_route',
			destination: { ...DESTINATION, name: 'VSAV 2', poiType: null },
		})
		expect(within(section('Destination')).queryByRole('img')).toBeNull()
	})

	it('destinationPoiType: the Type of the POI, null for a Moyen or an unknown POI', () => {
		const pois = [{ id: 'p1', poiTypeId: 't1' }]
		const types = [{ id: 't1', ...FIRE }]
		expect(destinationPoiType('p1', pois, types)).toEqual(FIRE)
		expect(destinationPoiType(null, pois, types)).toBeNull()
		expect(destinationPoiType('p2', pois, types)).toBeNull()
		expect(destinationPoiType('p1', pois, undefined)).toBeNull()
	})
})
