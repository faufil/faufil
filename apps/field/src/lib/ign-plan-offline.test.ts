import type { OperationPerimeter } from '@faufil/domain'

import { exceedsPackLimit, packableStyleUrl } from './ign-plan-offline'
import { ignPlanStyleUrl } from './ign-plan-style'
import { buildMapStyles } from './map-styles'
import { type OfflineMapCardInput, offlineMapCardState } from './offline-map-card'
import { buildOfflinePackMetadata } from './offline-map-pack'

const API = 'https://api.example.test'
const STYLES = buildMapStyles({ streetsStyleUrl: 'https://example.test/streets.json', apiUrl: API })
const SMALL: OperationPerimeter = { west: 4.5, south: 45.5, east: 4.51, north: 45.51 }
// About 200 km by 200 km: just under the limit. A region (5° by 4°) is far over it.
const AT_LIMIT: OperationPerimeter = { west: 5, south: 45, east: 7.5, north: 46.8 }
const REGION: OperationPerimeter = { west: 2, south: 43, east: 7, north: 47 }

// « Plan IGN » is the vector copy served by the active server's API.
describe('Plan IGN style', () => {
	it('follows the API of the active server profile', () => {
		expect(STYLES['ign-plan']).toBe(`${API}/map-styles/ign-plan.json`)
		expect(ignPlanStyleUrl(API, 'offline')).toBe(`${API}/map-styles/ign-plan-offline.json`)
	})

	it('packs the offline variant, whose source stops at zoom 14', () => {
		expect(packableStyleUrl(STYLES, 'ign-plan', API)).toBe(
			`${API}/map-styles/ign-plan-offline.json`,
		)
	})

	it('packs the other vector basemaps as they are, and no raster one', () => {
		expect(packableStyleUrl(STYLES, 'streets', API)).toBe('https://example.test/streets.json')
		expect(packableStyleUrl(STYLES, 'positron', API)).toBe(STYLES.positron)
		expect(packableStyleUrl(STYLES, 'dark', API)).toBe(STYLES.dark)
		for (const id of ['satellite', 'topo', 'ign-ortho', 'hot'] as const) {
			expect(packableStyleUrl(STYLES, id, API)).toBeNull()
		}
	})
})

// The IGN rate-limits its free service: a Plan IGN pack stays under 20 000 tiles.
describe('exceedsPackLimit', () => {
	it('holds Plan IGN to 20 000 estimated tiles', () => {
		expect(exceedsPackLimit('ign-plan', AT_LIMIT)).toBe(false)
		expect(exceedsPackLimit('ign-plan', REGION)).toBe(true)
	})

	it('leaves the other basemaps on their own limit', () => {
		expect(exceedsPackLimit('streets', REGION)).toBe(false)
		expect(exceedsPackLimit('positron', REGION)).toBe(false)
	})
})

function input(overrides: Partial<OfflineMapCardInput> = {}): OfflineMapCardInput {
	return {
		loaded: true,
		pack: null,
		error: null,
		perimeter: SMALL,
		selectedStyleId: 'ign-plan',
		selectedPackable: true,
		...overrides,
	}
}

describe('offlineMapCardState with Plan IGN', () => {
	it('downloads a Plan IGN of a usual Périmètre without warning', () => {
		expect(offlineMapCardState(input())).toEqual({
			kind: 'to-download',
			styleId: 'ign-plan',
			large: false,
		})
	})

	it('refuses a Plan IGN download over the limit', () => {
		expect(offlineMapCardState(input({ perimeter: REGION }))).toMatchObject({ kind: 'too-large' })
	})

	it('cannot update a Plan IGN pack whose Périmètre grew past the limit', () => {
		const metadata = buildOfflinePackMetadata('op-1', 'Alpha', SMALL, 0, 'ign-plan')
		const status = {
			state: 'complete' as const,
			percentage: 100,
			completedTileSize: 1,
			completedResourceSize: 1,
		}
		const state = offlineMapCardState(
			input({ pack: { metadata, status }, selectedStyleId: 'streets', perimeter: REGION }),
		)
		expect(state).toMatchObject({ kind: 'perimeter-changed', change: 'too-large' })
	})
})
