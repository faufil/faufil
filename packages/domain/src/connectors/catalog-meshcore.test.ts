import { describe, expect, it } from 'vitest'

import { CONNECTOR_TYPES } from './index'

describe('connector catalog, keyless types', () => {
	it('reads the readings of every type that has a key', () => {
		for (const definition of CONNECTOR_TYPES) {
			const translator = (definition as { readReadings?: unknown }).readReadings
			if ('keyless' in definition) expect(translator).toBeUndefined()
			else expect(translator).toBeTypeOf('function')
		}
	})
})
