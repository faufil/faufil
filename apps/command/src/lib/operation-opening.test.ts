import { afterEach, describe, expect, it } from 'vitest'

import {
	OPENED_BANNER_MS,
	PREPARING_REFETCH_MS,
	dismissOpenedBanner,
	isLiveReadingSinceOpening,
	isOpenedBannerDismissed,
	openingCoverage,
	showOpenedBanner,
	workspaceOperationRefetchInterval,
} from './operation-opening'

const OPENED = '2026-12-29T08:00:00.000Z'
const openedMs = new Date(OPENED).getTime()

describe('openingCoverage', () => {
	it('counts only the Moyens with a person or a beacon', () => {
		const coverage = openingCoverage({
			assetIds: ['crew', 'beacon', 'nobody'],
			crewAssetIds: ['crew'],
			beaconAssetIds: ['beacon'],
			sendingAssetIds: ['crew'],
		})
		expect(coverage).toEqual({ total: 2, sending: 1, missingIds: ['beacon'] })
	})

	it('ignores a reading from a Moyen that is no longer listed', () => {
		const coverage = openingCoverage({
			assetIds: ['a'],
			crewAssetIds: ['a', 'archived'],
			beaconAssetIds: [],
			sendingAssetIds: ['archived'],
		})
		expect(coverage).toEqual({ total: 1, sending: 0, missingIds: ['a'] })
	})

	it('has nothing missing when every counted Moyen sends', () => {
		const coverage = openingCoverage({
			assetIds: ['a', 'b'],
			crewAssetIds: ['a'],
			beaconAssetIds: ['b'],
			sendingAssetIds: ['b', 'a', 'a'],
		})
		expect(coverage).toEqual({ total: 2, sending: 2, missingIds: [] })
	})
})

describe('isLiveReadingSinceOpening', () => {
	it('does not count a manual placement, which has no accuracy', () => {
		expect(isLiveReadingSinceOpening({ accuracy: null, lastCapturedAt: OPENED }, OPENED)).toBe(
			false,
		)
	})

	it('counts a reading from the opening on, not one before it', () => {
		const before = new Date(openedMs - 1_000).toISOString()
		expect(isLiveReadingSinceOpening({ accuracy: 8, lastCapturedAt: OPENED }, OPENED)).toBe(true)
		expect(isLiveReadingSinceOpening({ accuracy: 8, lastCapturedAt: before }, OPENED)).toBe(false)
	})
})

describe('showOpenedBanner', () => {
	const missing = { total: 8, sending: 5, missingIds: ['a', 'b', 'c'] }

	it('shows while Moyens are missing, during the hour after the opening', () => {
		expect(showOpenedBanner(missing, OPENED, openedMs + 10 * 60_000, false)).toBe(true)
		expect(showOpenedBanner(missing, OPENED, openedMs + OPENED_BANNER_MS, false)).toBe(false)
	})

	it('goes once every Moyen sends, when closed, or with no Moyen to count', () => {
		const all = { total: 8, sending: 8, missingIds: [] }
		const none = { total: 0, sending: 0, missingIds: [] }
		expect(showOpenedBanner(all, OPENED, openedMs, false)).toBe(false)
		expect(showOpenedBanner(missing, OPENED, openedMs, true)).toBe(false)
		expect(showOpenedBanner(none, OPENED, openedMs, false)).toBe(false)
	})
})

describe('workspaceOperationRefetchInterval', () => {
	it('reads an Operation in preparation every 30 s', () => {
		const preparing = { status: 'PREPARING' as const, plannedEndAt: null, closedAt: null }
		expect(workspaceOperationRefetchInterval(preparing, openedMs)).toBe(PREPARING_REFETCH_MS)
	})

	it('stops once it is open without a planned end', () => {
		const open = { status: 'ACTIVE' as const, plannedEndAt: null, closedAt: null }
		expect(workspaceOperationRefetchInterval(open, openedMs)).toBe(false)
	})
})

describe('the cross', () => {
	afterEach(() => window.localStorage.clear())

	it('is remembered for this Operation only', () => {
		dismissOpenedBanner('op-1')
		expect(isOpenedBannerDismissed('op-1')).toBe(true)
		expect(isOpenedBannerDismissed('op-2')).toBe(false)
	})
})
