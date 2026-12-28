import { initialAssetTypeId } from './create-my-asset'

describe('initialAssetTypeId', () => {
	it('starts on the first pedestrian Type', () => {
		expect(
			initialAssetTypeId([
				{ id: 'bike', profile: 'vehicle' },
				{ id: 'foot', profile: 'pedestrian' },
				{ id: 'foot-2', profile: 'pedestrian' },
			]),
		).toBe('foot')
	})

	it('falls back to the first Type, then to none', () => {
		expect(initialAssetTypeId([{ id: 'bike', profile: 'vehicle' }])).toBe('bike')
		expect(initialAssetTypeId([])).toBeNull()
	})
})
