import { describe, expect, it } from 'vitest'

import {
	type AssetSheetStatus,
	type AutoStatusCode,
	buildStatusSegments,
	mergeAssetSheetPage,
} from './asset-sheet-history'

const MIN = 60_000
const T0 = Date.UTC(2026, 11, 1, 8)
const at = (minutes: number) => new Date(T0 + minutes * MIN)

const status = (code: string): AssetSheetStatus => ({ statusId: null, code, label: null })
const available = status('available')
const enRoute = status('en_route')
const active = status('active')
const unavailable = status('unavailable')
const autoStatuses = new Map<AutoStatusCode, AssetSheetStatus>([
	['available', available],
	['en_route', enRoute],
	['active', active],
])

function segments(
	changes: Parameters<typeof buildStatusSegments>[0]['changes'],
	current: AssetSheetStatus,
	window = { since: at(0), until: at(120) },
) {
	return buildStatusSegments({
		createdAt: at(0),
		initial: available,
		changes,
		autoStatuses,
		current,
		now: at(120),
		...window,
	})
}

describe('buildStatusSegments', () => {
	it('dispatch, arrival then manual available: four contiguous segments', () => {
		const result = segments(
			[
				{ at: at(10), kind: 'auto', code: 'en_route' },
				{ at: at(30), kind: 'auto', code: 'active' },
				{ at: at(50), kind: 'set', status: available },
			],
			available,
		)
		expect(result).toEqual([
			{ status: available, startedAt: at(0), endedAt: at(10) },
			{ status: enRoute, startedAt: at(10), endedAt: at(30) },
			{ status: active, startedAt: at(30), endedAt: at(50) },
			{ status: available, startedAt: at(50), endedAt: null },
		])
	})

	it('a Pause is sticky: the automatic pass after it does not apply', () => {
		const result = segments(
			[
				{ at: at(10), kind: 'set', status: unavailable },
				{ at: at(20), kind: 'auto', code: 'active' },
			],
			unavailable,
		)
		expect(result.map((segment) => segment.status)).toEqual([available, unavailable])
	})

	it('the last segment carries the current status', () => {
		const result = segments([{ at: at(10), kind: 'auto', code: 'en_route' }], unavailable)
		expect(result.at(-1)).toEqual({ status: unavailable, startedAt: at(10), endedAt: null })
	})

	it('cuts the segments to the window', () => {
		const result = segments([{ at: at(10), kind: 'auto', code: 'en_route' }], enRoute, {
			since: at(5),
			until: at(15),
		})
		expect(result).toEqual([
			{ status: available, startedAt: at(5), endedAt: at(10) },
			{ status: enRoute, startedAt: at(10), endedAt: at(15) },
		])
	})
})

describe('mergeAssetSheetPage', () => {
	it('orders by instant then id, and gives the cursor only when more remain', () => {
		const a = [
			{ at: at(3), id: 'a:2' },
			{ at: at(1), id: 'a:1' },
		]
		const b = [{ at: at(3), id: 'b:1' }]
		expect(mergeAssetSheetPage([a, b], 2)).toEqual({
			events: [
				{ at: at(3), id: 'b:1' },
				{ at: at(3), id: 'a:2' },
			],
			nextCursor: { at: at(3), id: 'a:2' },
		})
		expect(mergeAssetSheetPage([a, b], 3).nextCursor).toBeNull()
	})
})
