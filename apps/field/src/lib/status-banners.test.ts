import { activeStatusBanners } from './status-banners'

const NONE = {
	liaisonLost: false,
	locationDenied: false,
	moyenUnavailable: false,
	operationClosed: false,
	onMeTab: false,
}

describe('activeStatusBanners', () => {
	it('is empty when all is well', () => {
		expect(activeStatusBanners(NONE)).toEqual([])
	})

	it('puts the gravest first: Liaison, location, Moyen, Opération', () => {
		expect(
			activeStatusBanners({
				liaisonLost: true,
				locationDenied: true,
				moyenUnavailable: true,
				operationClosed: false,
				onMeTab: false,
			}),
		).toEqual(['liaison-lost', 'location-denied', 'moyen-unavailable'])
		expect(activeStatusBanners({ ...NONE, locationDenied: true, operationClosed: true })).toEqual([
			'location-denied',
			'closed',
		])
	})

	it('drops « Moyen indisponible » once the Opération is closed', () => {
		expect(activeStatusBanners({ ...NONE, moyenUnavailable: true, operationClosed: true })).toEqual(
			['closed'],
		)
	})

	it('drops « Moyen indisponible » on « Moi » only', () => {
		expect(activeStatusBanners({ ...NONE, moyenUnavailable: true, onMeTab: true })).toEqual([])
		expect(activeStatusBanners({ ...NONE, moyenUnavailable: true })).toEqual(['moyen-unavailable'])
	})
})
