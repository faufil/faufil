import { describe, expect, it } from 'vitest'

import { createOperationInputSchema, updateOperationInputSchema } from './operation'
import { createOrganizationInputSchema, updateOrganizationInputSchema } from './organization'

// A name made of spaces was accepted, and spaces around a name were kept.
describe('Operation and Organization names', () => {
	const id = '11111111-1111-1111-1111-111111111111'

	it('refuses an Operation name made only of spaces', () => {
		expect(updateOperationInputSchema.safeParse({ id, name: '   ' }).success).toBe(false)
		expect(
			createOperationInputSchema.safeParse({ name: ' \t ', owningOrganizationId: id, type: 'REAL' })
				.success,
		).toBe(false)
	})

	it('drops the spaces around an Operation name', () => {
		expect(updateOperationInputSchema.parse({ id, name: '  Alpha  ' }).name).toBe('Alpha')
	})

	it('applies the same rule to an Organization name', () => {
		expect(updateOrganizationInputSchema.safeParse({ id, name: '  ' }).success).toBe(false)
		expect(createOrganizationInputSchema.safeParse({ name: ' ', tag: 'AB' }).success).toBe(false)
		expect(updateOrganizationInputSchema.parse({ id, name: ' Secours ' }).name).toBe('Secours')
	})
})
