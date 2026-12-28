import { assetStatusCodeSchema } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { ASSET_STATUS_DEFAULT_SEED } from './asset-status-defaults'

describe('ASSET_STATUS_DEFAULT_SEED (2026-12-21 palette)', () => {
	it('pins the settled palette, one entry per known code', () => {
		const byCode = new Map(ASSET_STATUS_DEFAULT_SEED.map((s) => [s.code, s]))
		expect(byCode.get('available')).toEqual({
			code: 'available',
			color: '#15803d',
			isReserved: false,
		})
		expect(byCode.get('en_route')).toEqual({
			code: 'en_route',
			color: '#1d4ed8',
			isReserved: false,
		})
		expect(byCode.get('active')).toEqual({ code: 'active', color: '#6d28d9', isReserved: false })
		expect(byCode.get('unavailable')).toEqual({
			code: 'unavailable',
			color: '#57534e',
			isReserved: false,
		})
		expect(byCode.get('out_of_service')).toEqual({
			code: 'out_of_service',
			color: '#b91c1c',
			isReserved: true,
		})
	})

	it('covers every code in the domain enum, no more no less (fixed set of 5)', () => {
		// Guards against the seed drifting out of sync with the domain schema —
		// same shape as log-levels.test.ts's equivalent guard.
		expect(ASSET_STATUS_DEFAULT_SEED.map((s) => s.code).sort()).toEqual(
			[...assetStatusCodeSchema.options].sort(),
		)
	})

	it('reserves exactly one code — out_of_service — the rest dispatchable', () => {
		expect(ASSET_STATUS_DEFAULT_SEED.filter((s) => s.isReserved).map((s) => s.code)).toEqual([
			'out_of_service',
		])
	})
})
