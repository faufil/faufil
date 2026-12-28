import type { NotificationContent } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { notificationText } from './notification-text'

const t = createI18nInstance('fr').t
const text = (content: NotificationContent) => notificationText(content, t, 'fr')

const sos = {
	kind: 'alert',
	event: 'raised',
	state: 'open',
	cause: 'sos',
	personName: 'Marion Peyre',
	assetName: 'Binôme Laval',
	distanceMeters: 1200,
	expectedAt: null,
	unhandledMinutes: null,
} as const

// The texts of the validated mockup (docs/design-refs/2622-notifications-telephone).
describe('notificationText', () => {
	it('names the person of a SOS and says how far they are', () => {
		expect(text(sos)).toEqual({
			title: 'SOS · Marion Peyre',
			body: 'Binôme Laval · à 1,2 km de vous',
		})
		expect(text({ ...sos, distanceMeters: null }).body).toBe('Binôme Laval')
	})

	it('says how long an escalated SOS has waited', () => {
		expect(text({ ...sos, event: 'escalated', unhandledMinutes: 10 })).toEqual({
			title: 'SOS · Marion Peyre',
			body: 'Sans prise en charge depuis 10 min',
		})
	})

	it('gives the person and the expected time of a missed Check-in', () => {
		const expectedAt = new Date(2026, 11, 27, 14, 25).toISOString()
		expect(
			text({ ...sos, cause: 'check_in_missed', personName: 'Joël Grange', expectedAt }),
		).toEqual({ title: 'Check-in manqué', body: 'Joël Grange · attendu à 14:25' })
	})

	it('announces an Alerte closed since the push as closed', () => {
		expect(text({ ...sos, state: 'closed' })).toEqual({
			title: 'SOS terminé',
			body: 'Marion Peyre',
		})
	})

	it('gives the author and the message, urgent or not', () => {
		const message: NotificationContent = {
			kind: 'message',
			authorName: 'Claire Morel',
			urgent: false,
			text: 'Rendez-vous décalé à 15 h au col.',
			attachments: [],
		}
		expect(text(message)).toEqual({
			title: 'Claire Morel',
			body: 'Rendez-vous décalé à 15 h au col.',
		})
		expect(text({ ...message, urgent: true }).title).toBe('Urgent · Claire Morel')
		expect(text({ ...message, text: '', attachments: [{ mimeType: 'image/jpeg' }] }).body).toBe(
			'Photo',
		)
	})

	it('names a new destination and a recalled one', () => {
		const destination = {
			kind: 'destination',
			name: 'Refuge des Crêtes',
			distanceMeters: 3400,
			removed: false,
		} as const
		expect(text(destination)).toEqual({
			title: 'Nouvelle destination',
			body: 'Refuge des Crêtes · 3,4 km',
		})
		expect(text({ ...destination, removed: true, distanceMeters: null })).toEqual({
			title: 'Destination retirée',
			body: 'Refuge des Crêtes',
		})
	})

	it('names the point reached, and the next one in a Tournée', () => {
		expect(text({ kind: 'arrival', name: 'Refuge des Crêtes', tour: null })).toEqual({
			title: 'Arrivée : Refuge des Crêtes',
			body: 'Destination atteinte',
		})
		const next = { name: 'Fourche #6', distanceMeters: 800 }
		expect(text({ kind: 'arrival', name: 'Fourche #5', tour: { next } })).toEqual({
			title: 'Arrivée : Fourche #5',
			body: 'Suivant : Fourche #6 · 800 m',
		})
		expect(text({ kind: 'arrival', name: 'Fourche #6', tour: { next: null } }).body).toBe(
			'Tournée terminée',
		)
	})

	it('gives the new status and who changed it', () => {
		const status = {
			kind: 'status',
			status: { label: null, code: 'available' },
			changedBy: null,
		} as const
		expect(text(status)).toEqual({
			title: 'Statut : Disponible',
			body: 'Changé par la coordination',
		})
		expect(text({ ...status, changedBy: 'Joël Grange' }).body).toBe('Changé par Joël Grange')
	})

	it('never writes coordinates, only a distance', () => {
		const all = JSON.stringify([text(sos), text({ ...sos, cause: 'signal_lost' })])
		expect(all).not.toMatch(/\d+\.\d{3,}/)
	})
})
