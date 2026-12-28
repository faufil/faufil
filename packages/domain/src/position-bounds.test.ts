import { describe, expect, it } from 'vitest'

import {
	CAPTURED_AT_MAX_FUTURE_SKEW_MS,
	positionReportInputSchema,
	setManualPositionInputSchema,
} from './position'

const OPERATION_ID = '11111111-1111-4111-8111-111111111111'

// The audit's own reproductions: a future capturedAt permanently freezing
// a Moyen, and Infinity/NaN-producing sensor values slipping through unbounded.
describe('positionReportInputSchema bounds', () => {
	function validInput(overrides: Record<string, unknown> = {}) {
		return {
			operationId: OPERATION_ID,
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

	it('accepts a well-formed reading', () => {
		expect(() => positionReportInputSchema.parse(validInput())).not.toThrow()
	})

	it('rejects a capturedAt far in the future (would freeze the Moyen forever)', () => {
		expect(() =>
			positionReportInputSchema.parse(validInput({ capturedAt: new Date('2099-01-01T00:00:00Z') })),
		).toThrow()
	})

	it('accepts a capturedAt within the clock-skew tolerance', () => {
		const withinTolerance = new Date(Date.now() + CAPTURED_AT_MAX_FUTURE_SKEW_MS / 2)
		expect(() =>
			positionReportInputSchema.parse(validInput({ capturedAt: withinTolerance })),
		).not.toThrow()
	})

	it('rejects a capturedAt just past the clock-skew tolerance', () => {
		const pastTolerance = new Date(Date.now() + CAPTURED_AT_MAX_FUTURE_SKEW_MS * 2)
		expect(() =>
			positionReportInputSchema.parse(validInput({ capturedAt: pastTolerance })),
		).toThrow()
	})

	it('rejects out-of-domain latitude/longitude', () => {
		expect(() => positionReportInputSchema.parse(validInput({ lat: 1000 }))).toThrow()
		expect(() => positionReportInputSchema.parse(validInput({ lon: 88_888 }))).toThrow()
	})

	it('rejects a denormalized near-zero accuracy that would blow up the weighted average', () => {
		expect(() => positionReportInputSchema.parse(validInput({ accuracy: 1e-320 }))).toThrow()
	})

	it('rejects an Infinity accuracy', () => {
		expect(() =>
			positionReportInputSchema.parse(validInput({ accuracy: Number.POSITIVE_INFINITY })),
		).toThrow()
	})

	it('rejects a NaN accuracy', () => {
		expect(() => positionReportInputSchema.parse(validInput({ accuracy: Number.NaN }))).toThrow()
	})

	it('rejects an absurdly high accuracy', () => {
		expect(() => positionReportInputSchema.parse(validInput({ accuracy: 1_000_000 }))).toThrow()
	})

	it('rejects an out-of-range heading', () => {
		expect(() => positionReportInputSchema.parse(validInput({ heading: 720 }))).toThrow()
	})

	it('rejects a negative speed', () => {
		expect(() => positionReportInputSchema.parse(validInput({ speed: -5 }))).toThrow()
	})

	it('rejects an Infinity speed', () => {
		expect(() =>
			positionReportInputSchema.parse(validInput({ speed: Number.POSITIVE_INFINITY })),
		).toThrow()
	})
})

describe('setManualPositionInputSchema bounds', () => {
	it('rejects out-of-domain coordinates', () => {
		expect(() =>
			setManualPositionInputSchema.parse({
				operationId: OPERATION_ID,
				assetId: OPERATION_ID,
				lat: 1000,
				lon: 2,
			}),
		).toThrow()
	})
})
