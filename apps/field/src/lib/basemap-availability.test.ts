import { basemapAvailability, isBasemapAvailable } from './basemap-availability'

describe('basemapAvailability', () => {
	it('shows the chosen basemap and leaves every one available online', () => {
		const availability = basemapAvailability('satellite', false, 'streets')
		expect(availability).toEqual({ shownStyleId: 'satellite', offlineStyleId: null })
		expect(isBasemapAvailable(availability, 'topo')).toBe(true)
	})

	it("offline, falls back to the offline map's basemap so the map never goes blank", () => {
		const availability = basemapAvailability('satellite', true, 'streets')
		expect(availability).toEqual({ shownStyleId: 'streets', offlineStyleId: 'streets' })
		expect(isBasemapAvailable(availability, 'streets')).toBe(true)
		expect(isBasemapAvailable(availability, 'satellite')).toBe(false)
	})

	it('offline with no offline map, keeps the basemap on screen and greys out the others', () => {
		const availability = basemapAvailability('dark', true, null)
		expect(availability).toEqual({ shownStyleId: 'dark', offlineStyleId: 'dark' })
		expect(isBasemapAvailable(availability, 'positron')).toBe(false)
	})
})
