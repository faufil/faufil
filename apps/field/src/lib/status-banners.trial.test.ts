import { activeStatusBanners } from './status-banners'

// A trial Operation whose notifications were cut on Android after entering.
const base = {
	liaisonLost: false,
	locationDenied: false,
	moyenUnavailable: false,
	operationClosed: false,
	onMeTab: false,
}

describe('bandeau « Notifications coupées »', () => {
	it('s’affiche après la position refusée, avant la pause', () => {
		expect(
			activeStatusBanners({
				...base,
				locationDenied: true,
				moyenUnavailable: true,
				notificationsOff: true,
			}),
		).toEqual(['location-denied', 'notifications-off', 'moyen-unavailable'])
	})

	it('absent sans le signal, et une fois l’Opération clôturée', () => {
		expect(activeStatusBanners(base)).toEqual([])
		expect(activeStatusBanners({ ...base, notificationsOff: true, operationClosed: true })).toEqual(
			['closed'],
		)
	})
})
