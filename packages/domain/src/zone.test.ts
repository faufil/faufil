import { describe, expect, it } from 'vitest'

import { createZoneInputSchema, zoneGeometryInputSchema, zoneGeometrySchema } from './zone'

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const ZONE_TYPE_ID = '22222222-2222-2222-2222-222222222222'

function ring(vertexCount: number): [number, number][] {
	// A closed ring needs at least 4 points (first == last); vertices are spread
	// out so the shape stays a plausible polygon rather than degenerate.
	const points: [number, number][] = []
	for (let i = 0; i < vertexCount - 1; i++) {
		points.push([i * 0.0001, i * 0.0001])
	}
	points.push(points[0])
	return points
}

// No cap on vertex count meant an arbitrarily large polygon was accepted,
// then replayed on every client's map and fed to every routing recompute.
// Input only: `zoneGeometrySchema` (read/output) stays unbounded so a Zone
// imported before this cap existed (import-batch.ts bypasses input
// validation entirely) still reads back instead of 500ing zone.list.
describe('zoneGeometryInputSchema — vertex count bound', () => {
	it('accepts a reasonably sized polygon', () => {
		expect(() =>
			zoneGeometryInputSchema.parse({ type: 'Polygon', coordinates: [ring(10)] }),
		).not.toThrow()
	})

	it('rejects a ring with an absurd number of vertices', () => {
		expect(() =>
			zoneGeometryInputSchema.parse({ type: 'Polygon', coordinates: [ring(5000)] }),
		).toThrow()
	})
})

describe('zoneGeometrySchema — output stays unbounded', () => {
	it('accepts a ring with an absurd number of vertices', () => {
		expect(() =>
			zoneGeometrySchema.parse({ type: 'Polygon', coordinates: [ring(5000)] }),
		).not.toThrow()
	})
})

// A 100,000-character Zone name was accepted and stored as-is, same
// gap as POI/Operation names (reproduced by probe).
describe('createZoneInputSchema — name length bound', () => {
	it('accepts a normal name', () => {
		expect(() =>
			createZoneInputSchema.parse({
				operationId: OPERATION_ID,
				name: 'Zone rouge',
				zoneTypeId: ZONE_TYPE_ID,
				geometry: { type: 'Polygon', coordinates: [ring(10)] },
			}),
		).not.toThrow()
	})

	it('rejects an absurdly long name', () => {
		expect(() =>
			createZoneInputSchema.parse({
				operationId: OPERATION_ID,
				name: 'x'.repeat(100_000),
				zoneTypeId: ZONE_TYPE_ID,
				geometry: { type: 'Polygon', coordinates: [ring(10)] },
			}),
		).toThrow()
	})
})
