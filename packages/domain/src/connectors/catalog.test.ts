import { describe, expect, it } from 'vitest'

import {
	CONNECTOR_TYPES,
	MAX_REPORT_INTERVAL_SECONDS,
	MIN_REPORT_INTERVAL_SECONDS,
	connectorTypeDefinition,
	connectorTypeSchema,
} from './index'

describe('connector catalog', () => {
	it('names each type once, in lowercase', () => {
		const types = CONNECTOR_TYPES.map((definition) => definition.type)
		expect(new Set(types).size).toBe(types.length)
		for (const type of types) expect(type).toMatch(/^[a-z][a-z0-9_]*$/)
	})

	it('prefills an interval inside 10 s to 24 h', () => {
		for (const definition of CONNECTOR_TYPES) {
			expect(definition.defaultReportIntervalSeconds).toBeGreaterThanOrEqual(
				MIN_REPORT_INTERVAL_SECONDS,
			)
			expect(definition.defaultReportIntervalSeconds).toBeLessThanOrEqual(
				MAX_REPORT_INTERVAL_SECONDS,
			)
		}
	})

	it('holds generic at 300 s and rejects an unknown type', () => {
		expect(connectorTypeDefinition('generic')?.defaultReportIntervalSeconds).toBe(300)
		expect(connectorTypeDefinition('nope')).toBeUndefined()
		expect(connectorTypeSchema.safeParse('nope').success).toBe(false)
	})
})
