import { toForegroundNotice } from './foreground-notice'
import { MISSION_NOTIFICATION_ID } from './mission-notification'

const shownWithoutBanner = { foregroundPresentationOptions: { banner: false } }

describe('toForegroundNotice', () => {
	it('turns a notification iOS showed without a banner into the app message', () => {
		expect(
			toForegroundNotice({
				id: 'alert-1',
				title: 'SOS',
				body: 'Équipe Alpha',
				data: { target: 'Alerts', logEntryId: 'e1' },
				ios: shownWithoutBanner,
			}),
		).toEqual({
			key: expect.stringMatching(/^alert-1-/),
			title: 'SOS',
			body: 'Équipe Alpha',
			data: { target: 'Alerts', logEntryId: 'e1' },
		})
	})

	it('gives each delivery its own key, so the next one restarts the countdown', () => {
		const delivered = { id: 'msg', title: 't', body: 'b', ios: shownWithoutBanner }
		expect(toForegroundNotice(delivered)?.key).not.toBe(toForegroundNotice(delivered)?.key)
	})

	it('leaves a notification iOS shows with its own banner (a scheduled reminder)', () => {
		expect(
			toForegroundNotice({
				title: 'Tout va bien ?',
				body: 'b',
				ios: { foregroundPresentationOptions: { banner: true } },
			}),
		).toBeNull()
	})

	it('never shows the ongoing tracking notification', () => {
		expect(
			toForegroundNotice({
				id: MISSION_NOTIFICATION_ID,
				title: 'Cap Vert',
				body: 'Transmis 10:45',
				ios: { ...shownWithoutBanner, interruptionLevel: 'passive' },
			}),
		).toBeNull()
	})

	// An Information is passive too (no sound, screen left off), but still a message.
	it('shows an Information, passive as it is', () => {
		const notice = toForegroundNotice({
			id: 'info-1',
			title: 'Statut changé',
			body: 'Disponible',
			ios: { ...shownWithoutBanner, interruptionLevel: 'passive' },
		})
		expect(notice?.title).toBe('Statut changé')
	})

	it('shows nothing for an empty notification', () => {
		expect(toForegroundNotice({ ios: shownWithoutBanner })).toBeNull()
		expect(toForegroundNotice(undefined)).toBeNull()
	})
})
