import { describe, expect, it } from 'vitest'

import { truncateMarkerLabel } from './marker-label'

describe('truncateMarkerLabel', () => {
	it('keeps a name of 20 characters', () => {
		expect(truncateMarkerLabel('Binôme A1 — Claire M')).toBe('Binôme A1 — Claire M')
	})

	it('cuts a longer name at 20 characters with an ellipsis', () => {
		expect(truncateMarkerLabel('Binôme A1 — Claire et Malik')).toBe('Binôme A1 — Claire e…')
	})
})
