import { describe, expect, it } from 'vitest'

import { reportByNodeInputSchema } from './tracker'

// `reportByNodeInputSchema` used to declare its own unbounded lat/lon/
// accuracy/heading/speed/capturedAt instead of reusing `positionReportInputSchema`'s
// bounded primitives, even though it feeds the exact same `positions` insert +
// `recomputeAssetPosition` pipeline (packages/shared/src/routers/tracker.ts's
// `applyNodeReport`).
describe('reportByNodeInputSchema bounds', () => {
	function validInput(overrides: Record<string, unknown> = {}) {
		return {
			nodeId: '!deadbeef',
			lat: 45.75,
			lon: 4.85,
			capturedAt: new Date('2026-08-11T10:00:00Z'),
			...overrides,
		}
	}

	it('accepts a well-formed report with no accuracy (Meshtastic carries none)', () => {
		expect(() => reportByNodeInputSchema.parse(validInput())).not.toThrow()
	})

	it('rejects out-of-domain latitude/longitude', () => {
		expect(() => reportByNodeInputSchema.parse(validInput({ lat: 1000 }))).toThrow()
	})

	it('rejects a capturedAt far in the future', () => {
		expect(() =>
			reportByNodeInputSchema.parse(validInput({ capturedAt: new Date('2099-01-01T00:00:00Z') })),
		).toThrow()
	})

	it('rejects an Infinity accuracy when one is supplied', () => {
		expect(() =>
			reportByNodeInputSchema.parse(validInput({ accuracy: Number.POSITIVE_INFINITY })),
		).toThrow()
	})

	it('rejects an out-of-range heading', () => {
		expect(() => reportByNodeInputSchema.parse(validInput({ heading: 720 }))).toThrow()
	})

	it('rejects a negative speed', () => {
		expect(() => reportByNodeInputSchema.parse(validInput({ speed: -5 }))).toThrow()
	})
})
