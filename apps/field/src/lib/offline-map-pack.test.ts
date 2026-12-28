import type { OperationPerimeter } from '@faufil/domain'

import {
	OFFLINE_PACK_WARN_TILE_COUNT_THRESHOLD,
	buildOfflinePackMetadata,
	byteSizeMessageKey,
	estimateTileCount,
	exceedsWarnThreshold,
	findOfflinePackForOperation,
	isOfflinePackMetadata,
	toByteSizeDisplay,
	toErrorMessage,
} from './offline-map-pack'

// A ~1° square around Lyon — small enough that the tile-count arithmetic below can be
// reasoned about by hand at each zoom level.
const LYON: OperationPerimeter = { west: 4.5, south: 45.5, east: 5.5, north: 46.5 }

// Spans exactly the 4 quadrants around the prime meridian/equator, well clear of the
// antimeridian and pole rounding edge cases a literal [-180, 180] box would hit — at
// zoom 1 there are only 2x2 = 4 tiles in existence, and this box straddles all of them.
const FOUR_QUADRANTS: OperationPerimeter = { west: -90, south: -45, east: 90, north: 45 }

describe('estimateTileCount', () => {
	it('counts exactly one tile at zoom 0, whatever the (valid) bounding box', () => {
		// At zoom 0 the entire world is one tile — a floor on the count that holds for
		// any Périmètre schema-valid rectangle, narrow ones included.
		expect(estimateTileCount(LYON, 0, 0)).toBe(1)
		expect(estimateTileCount(FOUR_QUADRANTS, 0, 0)).toBe(1)
	})

	it('counts 4 tiles for a box spanning all 4 quadrants at zoom 1', () => {
		expect(estimateTileCount(FOUR_QUADRANTS, 1, 1)).toBe(4)
	})

	it('sums across a zoom range rather than only the last level', () => {
		const singleLevel = estimateTileCount(FOUR_QUADRANTS, 1, 1)
		const twoLevels = estimateTileCount(FOUR_QUADRANTS, 0, 1)
		expect(twoLevels).toBe(1 + singleLevel)
	})

	it('grows monotonically with a wider bounding box at a fixed zoom', () => {
		const narrow = estimateTileCount(LYON, 10, 10)
		const wide = estimateTileCount({ west: 3, south: 44, east: 7, north: 48 }, 10, 10)
		expect(wide).toBeGreaterThan(narrow)
	})

	it('never returns zero for a non-empty bounding box (always at least 1x1 tile)', () => {
		expect(estimateTileCount(LYON, 14, 14)).toBeGreaterThanOrEqual(1)
	})

	it('does not throw on a Périmètre reaching the schema-allowed latitude extremes', () => {
		const nearPole: OperationPerimeter = { west: -10, south: 80, east: 10, north: 89 }
		expect(() => estimateTileCount(nearPole, 0, 5)).not.toThrow()
		expect(Number.isFinite(estimateTileCount(nearPole, 0, 5))).toBe(true)
	})
})

describe('exceedsWarnThreshold', () => {
	it('is false at and below the threshold', () => {
		expect(exceedsWarnThreshold(OFFLINE_PACK_WARN_TILE_COUNT_THRESHOLD)).toBe(false)
		expect(exceedsWarnThreshold(0)).toBe(false)
	})

	it('is true just above the threshold', () => {
		expect(exceedsWarnThreshold(OFFLINE_PACK_WARN_TILE_COUNT_THRESHOLD + 1)).toBe(true)
	})
})

describe('toByteSizeDisplay', () => {
	it('stays in bytes under 1 KiB', () => {
		expect(toByteSizeDisplay(500)).toEqual({ unit: 'bytes', value: 500 })
	})

	it('switches to KB with one decimal under 10', () => {
		expect(toByteSizeDisplay(2048)).toEqual({ unit: 'kb', value: '2.0' })
	})

	it('rounds to an integer at 10 units and above', () => {
		expect(toByteSizeDisplay(15 * 1024)).toEqual({ unit: 'kb', value: '15' })
	})

	it('switches to MB and GB as the value grows', () => {
		expect(toByteSizeDisplay(5 * 1024 * 1024)).toEqual({ unit: 'mb', value: '5.0' })
		expect(toByteSizeDisplay(2 * 1024 * 1024 * 1024)).toEqual({ unit: 'gb', value: '2.0' })
	})

	it('never overflows past GB', () => {
		expect(toByteSizeDisplay(500 * 1024 * 1024 * 1024)).toEqual({ unit: 'gb', value: '500' })
	})
})

describe('byteSizeMessageKey', () => {
	it('maps each unit to a distinct i18n key', () => {
		expect(byteSizeMessageKey({ unit: 'bytes', value: 1 })).toBe('common.byteSize.bytes')
		expect(byteSizeMessageKey({ unit: 'kb', value: '1' })).toBe('common.byteSize.kb')
		expect(byteSizeMessageKey({ unit: 'mb', value: '1' })).toBe('common.byteSize.mb')
		expect(byteSizeMessageKey({ unit: 'gb', value: '1' })).toBe('common.byteSize.gb')
	})
})

const DOWNLOADED_AT = 1_755_000_000_000

describe('isOfflinePackMetadata', () => {
	it('accepts a well-formed metadata object', () => {
		const metadata = buildOfflinePackMetadata(
			'op-1',
			'Opération Alpha',
			LYON,
			DOWNLOADED_AT,
			'positron',
		)
		expect(isOfflinePackMetadata(metadata)).toBe(true)
	})

	// A Pack downloaded before this decision never wrote a `mapStyleId`
	// at all: absence is "ancien", not malformed (the guard tolerates it), unlike a
	// present-but-foreign value (rejected below).
	it('accepts a well-formed metadata object with no mapStyleId (a Pack from an older version)', () => {
		const { mapStyleId: _mapStyleId, ...withoutStyle } = buildOfflinePackMetadata(
			'op-1',
			'Opération Alpha',
			LYON,
			DOWNLOADED_AT,
			'streets',
		)
		expect(isOfflinePackMetadata(withoutStyle)).toBe(true)
	})

	it.each([
		null,
		undefined,
		'not-an-object',
		42,
		{},
		{ operationId: 'op-1' },
		{
			operationId: 'op-1',
			operationName: 'Alpha',
			west: 'not-a-number',
			south: 0,
			east: 0,
			north: 0,
		},
		{
			operationId: 'op-1',
			operationName: 'Alpha',
			west: 0,
			south: 0,
			east: 0,
			north: 0,
			// downloadedAt missing entirely
		},
		{
			operationId: 'op-1',
			operationName: 'Alpha',
			west: 0,
			south: 0,
			east: 0,
			north: 0,
			downloadedAt: DOWNLOADED_AT,
			mapStyleId: 'not-a-real-style',
		},
	])('rejects %p', (value) => {
		expect(isOfflinePackMetadata(value)).toBe(false)
	})
})

describe('buildOfflinePackMetadata', () => {
	it('carries the packed mapStyleId through', () => {
		const metadata = buildOfflinePackMetadata(
			'op-1',
			'Opération Alpha',
			LYON,
			DOWNLOADED_AT,
			'dark',
		)
		expect(metadata.mapStyleId).toBe('dark')
	})
})

describe('findOfflinePackForOperation', () => {
	it('finds the pack whose metadata operationId matches', () => {
		const packs = [
			{
				id: 'pack-1',
				metadata: buildOfflinePackMetadata('op-1', 'Alpha', LYON, DOWNLOADED_AT, 'positron'),
			},
			{
				id: 'pack-2',
				metadata: buildOfflinePackMetadata('op-2', 'Bravo', LYON, DOWNLOADED_AT, 'positron'),
			},
		]
		expect(findOfflinePackForOperation(packs, 'op-2')?.id).toBe('pack-2')
	})

	it('returns undefined when no pack matches', () => {
		const packs = [
			{
				id: 'pack-1',
				metadata: buildOfflinePackMetadata('op-1', 'Alpha', LYON, DOWNLOADED_AT, 'positron'),
			},
		]
		expect(findOfflinePackForOperation(packs, 'op-404')).toBeUndefined()
	})

	it('ignores packs with malformed metadata rather than throwing', () => {
		const packs = [{ id: 'pack-1', metadata: { foo: 'bar' } }]
		expect(findOfflinePackForOperation(packs, 'op-1')).toBeUndefined()
	})
})

describe('toErrorMessage', () => {
	it('reads the message off a real Error', () => {
		expect(toErrorMessage(new Error('boom'))).toBe('boom')
	})

	it('stringifies anything that is not an Error, since a rejected native-module promise is not guaranteed one', () => {
		expect(toErrorMessage('network down')).toBe('network down')
		expect(toErrorMessage({ code: 'ENOTFOUND' })).toBe('[object Object]')
		expect(toErrorMessage(null)).toBe('null')
	})
})
