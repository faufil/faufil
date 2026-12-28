import { describe, expect, it } from 'vitest'

import { positionReportBatchInputSchema } from './position'

const OPERATION_ID = '11111111-1111-4111-8111-111111111111'

function reading(overrides: Record<string, unknown> = {}) {
	return {
		lat: 45.75,
		lon: 4.85,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: 42,
		capturedAt: new Date('2026-08-11T10:00:00Z'),
		...overrides,
	}
}

describe('positionReportBatchInputSchema', () => {
	it('accepts a lot of readings under one hoisted operationId', () => {
		const parsed = positionReportBatchInputSchema.parse({
			operationId: OPERATION_ID,
			readings: [reading(), reading({ lat: 45.76 })],
		})

		expect(parsed.readings).toHaveLength(2)
		expect(parsed.operationId).toBe(OPERATION_ID)
	})

	// The Operation lives on the lot, never on a reading — a client only ever
	// reports against its own current Assignment, so there is nothing to validate
	// per reading and nothing for a caller to disagree with itself about.
	it('strips a per-reading operationId rather than letting a lot span Operations', () => {
		const parsed = positionReportBatchInputSchema.parse({
			operationId: OPERATION_ID,
			readings: [{ ...reading(), operationId: '22222222-2222-4222-8222-222222222222' }],
		})

		expect(parsed.readings[0]).not.toHaveProperty('operationId')
	})

	it('rejects an empty lot — nothing to report is a client bug, not a no-op', () => {
		expect(() =>
			positionReportBatchInputSchema.parse({ operationId: OPERATION_ID, readings: [] }),
		).toThrow()
	})

	it('accepts exactly 100 readings and rejects 101', () => {
		const hundred = Array.from({ length: 100 }, () => reading())
		expect(() =>
			positionReportBatchInputSchema.parse({ operationId: OPERATION_ID, readings: hundred }),
		).not.toThrow()
		expect(() =>
			positionReportBatchInputSchema.parse({
				operationId: OPERATION_ID,
				readings: [...hundred, reading()],
			}),
		).toThrow()
	})

	// Same `z.coerce.date()` wire concern as the unit schema: no superjson
	// transformer, so a client `Date` arrives as an ISO string.
	it('coerces a wire-serialized capturedAt string back into a Date', () => {
		const parsed = positionReportBatchInputSchema.parse({
			operationId: OPERATION_ID,
			readings: [{ ...reading(), capturedAt: '2026-08-11T10:00:00.000Z' }],
		})

		expect(parsed.readings[0].capturedAt).toEqual(new Date('2026-08-11T10:00:00.000Z'))
	})

	it('rejects a reading with a non-positive accuracy, like the unit schema', () => {
		expect(() =>
			positionReportBatchInputSchema.parse({
				operationId: OPERATION_ID,
				readings: [reading({ accuracy: 0 })],
			}),
		).toThrow()
	})
})
