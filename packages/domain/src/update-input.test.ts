import { describe, expect, it } from 'vitest'

import { updateOrganizationInputSchema } from './organization'
import { EMPTY_UPDATE_ISSUE } from './update-input'
import { updateZoneTypeInputSchema } from './zone-type'

// An update with only `id` is refused by the schema, before any query.
describe('requireUpdateFields', () => {
	const id = '11111111-1111-1111-1111-111111111111'

	it('refuses an update with only an id', () => {
		const result = updateOrganizationInputSchema.safeParse({ id })
		expect(result.success).toBe(false)
		expect(result.error?.issues.map((issue) => issue.message)).toEqual([EMPTY_UPDATE_ISSUE])
	})

	it('refuses fields left undefined, and fields the schema does not know', () => {
		expect(updateOrganizationInputSchema.safeParse({ id, name: undefined }).success).toBe(false)
		expect(updateOrganizationInputSchema.safeParse({ id, unknown: 'x' }).success).toBe(false)
	})

	it('counts a field set to null as a change', () => {
		expect(updateOrganizationInputSchema.safeParse({ id, logoUrl: null }).success).toBe(true)
		expect(updateZoneTypeInputSchema.safeParse({ id, fillColor: null }).success).toBe(true)
	})

	it('accepts a single field', () => {
		expect(updateZoneTypeInputSchema.safeParse({ id, name: 'Périmètre' }).success).toBe(true)
	})
})
