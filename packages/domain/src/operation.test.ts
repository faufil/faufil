import { describe, expect, it } from 'vitest'

import { createOperationInputSchema, operationPerimeterSchema } from './operation'

// The Périmètre's own validation (west < east, south < north,
// coordinates within range, all four bounds required together) is decidable in
// pure code, so it's tested here rather than only through a full router round-trip.
describe('operationPerimeterSchema', () => {
	it('accepts a valid rectangle', () => {
		const result = operationPerimeterSchema.safeParse({
			west: 4.5,
			south: 45.5,
			east: 5.0,
			north: 46.0,
		})
		expect(result.success).toBe(true)
	})

	it('rejects west >= east', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: 5.0, south: 45.0, east: 4.0, north: 46.0 })
				.success,
		).toBe(false)
		expect(
			operationPerimeterSchema.safeParse({ west: 5.0, south: 45.0, east: 5.0, north: 46.0 })
				.success,
		).toBe(false)
	})

	it('rejects south >= north', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: 4.0, south: 46.0, east: 5.0, north: 45.0 })
				.success,
		).toBe(false)
		expect(
			operationPerimeterSchema.safeParse({ west: 4.0, south: 46.0, east: 5.0, north: 46.0 })
				.success,
		).toBe(false)
	})

	it('rejects longitudes outside [-180, 180]', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: -200, south: 45.0, east: 5.0, north: 46.0 })
				.success,
		).toBe(false)
		expect(
			operationPerimeterSchema.safeParse({ west: 4.0, south: 45.0, east: 200, north: 46.0 })
				.success,
		).toBe(false)
	})

	it('rejects latitudes outside [-90, 90]', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: 4.0, south: -100, east: 5.0, north: 46.0 })
				.success,
		).toBe(false)
		expect(
			operationPerimeterSchema.safeParse({ west: 4.0, south: 45.0, east: 5.0, north: 100 }).success,
		).toBe(false)
	})

	it('rejects a rectangle missing one of the four bounds', () => {
		expect(operationPerimeterSchema.safeParse({ west: 4.0, south: 45.0, east: 5.0 }).success).toBe(
			false,
		)
	})

	it('accepts a département-scale rectangle without complaint', () => {
		// Roughly the Rhône department: comfortably above the minimum guard,
		// comfortably below the maximum one.
		const result = operationPerimeterSchema.safeParse({
			west: 4.3,
			south: 45.5,
			east: 5.1,
			north: 46.2,
		})
		expect(result.success).toBe(true)
	})

	it('rejects a continental-scale rectangle', () => {
		// Roughly all of Europe — the exact "rectangle qui a dérapé" seen in use.
		expect(
			operationPerimeterSchema.safeParse({ west: -10, south: 35, east: 40, north: 70 }).success,
		).toBe(false)
		// Either axis alone is enough to trip the guard.
		expect(
			operationPerimeterSchema.safeParse({ west: -10, south: 45, east: 40, north: 46 }).success,
		).toBe(false)
		expect(
			operationPerimeterSchema.safeParse({ west: 4, south: 35, east: 5, north: 70 }).success,
		).toBe(false)
	})

	it('accepts a rectangle right at the maximum span', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: 0, south: 45, east: 20, north: 65 }).success,
		).toBe(true)
	})

	it('rejects a degenerate, few-meters rectangle', () => {
		expect(
			operationPerimeterSchema.safeParse({ west: 4.5, south: 45.5, east: 4.5001, north: 45.5001 })
				.success,
		).toBe(false)
		// Either axis alone is enough to trip the guard.
		expect(
			operationPerimeterSchema.safeParse({ west: 4.5, south: 45.5, east: 4.5001, north: 46.0 })
				.success,
		).toBe(false)
	})

	it('accepts a rectangle right at the minimum span', () => {
		// west/south at 0 so the span subtracts exactly, without floating-point
		// drift (4.52 - 4.5 famously falls a hair short of 0.02 in JS).
		expect(
			operationPerimeterSchema.safeParse({ west: 0, south: 0, east: 0.02, north: 0.02 }).success,
		).toBe(true)
	})
})

// A 100,000-character Operation name was accepted and stored as-is
// (reproduced by probe).
describe('createOperationInputSchema — name length bound', () => {
	it('rejects an absurdly long name', () => {
		expect(() =>
			createOperationInputSchema.parse({
				name: 'x'.repeat(100_000),
				owningOrganizationId: '11111111-1111-1111-1111-111111111111',
				type: 'REAL',
			}),
		).toThrow()
	})
})
