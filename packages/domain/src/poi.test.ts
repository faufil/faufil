import { describe, expect, it } from 'vitest'

import { createPoiInputSchema } from './poi'

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const POI_TYPE_ID = '22222222-2222-2222-2222-222222222222'

// A 100,000-character POI name was accepted and stored as-is
// (reproduced by probe).
describe('createPoiInputSchema — name length bound', () => {
	it('accepts a normal name', () => {
		expect(() =>
			createPoiInputSchema.parse({
				operationId: OPERATION_ID,
				name: 'Poste de secours',
				poiTypeId: POI_TYPE_ID,
				lat: 45.75,
				lon: 4.85,
			}),
		).not.toThrow()
	})

	it('rejects an absurdly long name', () => {
		expect(() =>
			createPoiInputSchema.parse({
				operationId: OPERATION_ID,
				name: 'x'.repeat(100_000),
				poiTypeId: POI_TYPE_ID,
				lat: 45.75,
				lon: 4.85,
			}),
		).toThrow()
	})
})
