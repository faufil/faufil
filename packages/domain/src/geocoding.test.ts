import { describe, expect, it } from 'vitest'

import { geocodeSearchInputSchema } from './geocoding'

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'

// The geocoding query had no `.max()`, forwarding an unbounded string
// as-is to the self-hosted geocoder.
describe('geocodeSearchInputSchema — query length bound', () => {
	it('accepts a normal query', () => {
		expect(() =>
			geocodeSearchInputSchema.parse({ query: 'Tour Eiffel', operationId: OPERATION_ID }),
		).not.toThrow()
	})

	it('rejects an absurdly long query', () => {
		expect(() =>
			geocodeSearchInputSchema.parse({ query: 'x'.repeat(100_000), operationId: OPERATION_ID }),
		).toThrow()
	})
})
