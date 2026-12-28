import { createI18nInstance } from '@faufil/i18n'

import type { MissionNotificationView } from './mission-notification'
import {
	type OwnTrackingNotification,
	type TrackingNotificationInput,
	buildTrackingNotifications,
	sameOwnNotification,
	sameServiceText,
} from './tracking-notification'

function translator(language: 'fr' | 'en') {
	const i18n = createI18nInstance(language)
	return (key: string, options?: Record<string, unknown>) => i18n.t(key, options)
}

const at = (hours: number, minutes: number) => new Date(2026, 11, 27, hours, minutes)

const AVAILABLE = { label: null, code: 'available' }

const REST: MissionNotificationView = {
	variant: 'status-only',
	status: AVAILABLE,
	poiName: null,
	distanceMeters: null,
	progressPercent: null,
	arrivedLocally: false,
	target: 'Me',
	lastReportedAtMs: at(14, 31).getTime(),
	operationName: 'Veille du massif',
}

const EN_ROUTE: MissionNotificationView = {
	...REST,
	variant: 'mission',
	status: { label: null, code: 'en_route' },
	poiName: 'Refuge des Crêtes',
	distanceMeters: 1200,
	progressPercent: 65,
	target: 'Map',
}

function build(input: Partial<TrackingNotificationInput>, language: 'fr' | 'en' = 'fr') {
	return buildTrackingNotifications(
		{ view: REST, offline: null, nextCheckInAt: null, ...input },
		translator(language),
		language,
	)
}

describe('buildTrackingNotifications', () => {
	it('at rest, only the service notification shows, with the status and the time', () => {
		expect(build({})).toEqual({
			service: { title: 'Veille du massif', text: 'Disponible · position transmise à 14:31' },
			own: null,
		})
		expect(build({}, 'en').service).toEqual({
			title: 'Veille du massif',
			text: 'Available · position sent at 2:31 PM',
		})
	})

	it('before any position is sent, the service text is the status alone', () => {
		expect(build({ view: { ...REST, lastReportedAtMs: null } }).service?.text).toBe('Disponible')
	})

	it('nothing acquired: neither notification', () => {
		expect(build({ view: { ...REST, variant: 'none' } })).toEqual({ service: null, own: null })
	})

	it('en route: destination, distance, time, progress bar and the green badge', () => {
		const { own } = build({ view: EN_ROUTE })
		expect(own).toEqual({
			kind: 'route',
			title: 'Refuge des Crêtes',
			body: '1,2 km · position transmise à 14:31',
			progressPercent: 65,
			badge: 'destination',
			target: 'Map',
		})
		expect(build({ view: EN_ROUTE }, 'en').own?.body).toBe('1.2 km · position sent at 2:31 PM')
	})

	it('without network: since when, what happens to the positions, the amber badge', () => {
		const { own } = build({ offline: { since: at(14, 12) } })
		expect(own).toEqual({
			kind: 'offline',
			title: 'Veille du massif',
			body: 'Sans réseau depuis 14:12. Vos positions partiront au retour du réseau.',
			progressPercent: null,
			badge: 'offline',
			target: 'Me',
		})
		expect(build({ offline: { since: at(14, 12) } }, 'en').own?.body).toBe(
			'No network since 2:12 PM. Your positions will be sent when the network is back.',
		)
	})

	it('without network and not knowing since when, writes no time', () => {
		expect(build({ offline: { since: null } }).own?.body).toBe(
			'Sans réseau. Vos positions partiront au retour du réseau.',
		)
	})

	it('Sortie en solo: the next Check-in', () => {
		expect(build({ nextCheckInAt: at(15, 10) }).own).toEqual({
			kind: 'solo',
			title: 'Sortie en solo',
			body: 'Prochain Check-in à 15:10',
			progressPercent: null,
			badge: null,
			target: 'Me',
		})
		expect(build({ nextCheckInAt: at(15, 10) }, 'en').own).toMatchObject({
			title: 'Solo outing',
			body: 'Next check-in at 3:10 PM',
		})
	})

	it('en route during a Sortie en solo: the destination stays the title, the Check-in moves to the text', () => {
		expect(build({ view: EN_ROUTE, nextCheckInAt: at(15, 10) }).own).toMatchObject({
			kind: 'route',
			title: 'Refuge des Crêtes',
			body: '1,2 km · prochain Check-in à 15:10',
			badge: 'destination',
		})
	})

	it('en route without network: the text and the badge say so', () => {
		expect(build({ view: EN_ROUTE, offline: { since: at(14, 12) } }).own).toMatchObject({
			body: '1,2 km · sans réseau depuis 14:12',
			badge: 'offline',
		})
	})

	it('Sortie en solo without network: the Check-in, then the network', () => {
		expect(build({ nextCheckInAt: at(15, 10), offline: { since: at(14, 12) } }).own).toMatchObject({
			kind: 'solo',
			body: 'Prochain Check-in à 15:10 · sans réseau depuis 14:12',
			badge: 'offline',
		})
	})
})

describe('render gates', () => {
	const own: OwnTrackingNotification = {
		kind: 'route',
		title: 'Refuge',
		body: '1,2 km',
		progressPercent: 10,
		badge: 'destination',
		target: 'Map',
	}

	it('the same text is not pushed twice', () => {
		expect(sameServiceText({ title: 'a', text: 'b' }, { title: 'a', text: 'b' })).toBe(true)
		expect(sameServiceText({ title: 'a', text: 'b' }, { title: 'a', text: 'c' })).toBe(false)
		expect(sameServiceText(null, { title: 'a', text: 'b' })).toBe(false)
		expect(sameOwnNotification(own, { ...own })).toBe(true)
		expect(sameOwnNotification(own, { ...own, progressPercent: 11 })).toBe(false)
		expect(sameOwnNotification(own, { ...own, badge: 'offline' })).toBe(false)
		expect(sameOwnNotification(null, null)).toBe(true)
		expect(sameOwnNotification(own, null)).toBe(false)
	})
})
