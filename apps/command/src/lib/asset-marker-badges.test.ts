import { describe, expect, it } from 'vitest'

import {
	type AssetMarkerBadgesInput,
	assetMarkerBadges,
	hasMarkerBadge,
	unreadByAsset,
} from './asset-marker-badges'

const NOW = Date.parse('2026-12-22T15:00:00Z')
const MIN = 60_000

function input(overrides: Partial<AssetMarkerBadgesInput> = {}): AssetMarkerBadgesInput {
	return {
		statusCode: 'en_route',
		lastCapturedAt: new Date(NOW - MIN),
		unread: 0,
		soloOuting: undefined,
		alarm: null,
		now: NOW,
		replay: false,
		...overrides,
	}
}

describe('assetMarkerBadges: stale position (top right)', () => {
	it('shows nothing under 10 minutes', () => {
		expect(assetMarkerBadges(input({ lastCapturedAt: new Date(NOW - 9 * MIN) })).stale).toBeNull()
	})

	it('turns amber from 10 minutes', () => {
		expect(assetMarkerBadges(input({ lastCapturedAt: new Date(NOW - 10 * MIN) })).stale).toBe(
			'warning',
		)
	})

	it('turns red from 1 hour', () => {
		expect(assetMarkerBadges(input({ lastCapturedAt: new Date(NOW - 61 * MIN) })).stale).toBe(
			'danger',
		)
	})

	it.each(['unavailable', 'out_of_service'] as const)('never shows on a %s Moyen', (statusCode) => {
		const old = new Date(NOW - 5 * 60 * MIN)
		expect(assetMarkerBadges(input({ statusCode, lastCapturedAt: old })).stale).toBeNull()
	})

	it('shows nothing while replaying', () => {
		const old = new Date(NOW - 5 * 60 * MIN)
		expect(assetMarkerBadges(input({ lastCapturedAt: old, replay: true })).stale).toBeNull()
	})
})

describe('assetMarkerBadges: unread messages (top left)', () => {
	it('carries the count, nothing at zero', () => {
		expect(assetMarkerBadges(input({ unread: 3 })).unread).toBe(3)
		expect(hasMarkerBadge(assetMarkerBadges(input({ unread: 0 })))).toBe(false)
	})
})

describe('assetMarkerBadges: Sortie en solo (bottom left)', () => {
	const outing = (dueInMs: number, noNetworkUntil: Date | null = null) => ({
		nextCheckInDueAt: new Date(NOW + dueInMs),
		noNetworkUntil,
	})

	it('shows nothing without a Sortie', () => {
		expect(assetMarkerBadges(input()).solo).toBeNull()
	})

	it('is white while the Check-in is not due', () => {
		expect(assetMarkerBadges(input({ soloOuting: outing(12 * MIN) })).solo).toBe('ok')
	})

	it('stays white while out of network', () => {
		const soloOuting = outing(-5 * MIN, new Date(NOW + 30 * MIN))
		expect(assetMarkerBadges(input({ soloOuting })).solo).toBe('ok')
	})

	it('turns amber during the grace delay', () => {
		expect(assetMarkerBadges(input({ soloOuting: outing(-3 * MIN) })).solo).toBe('grace')
	})

	it('stays amber once the Check-in is overdue and no Alerte is open', () => {
		expect(assetMarkerBadges(input({ soloOuting: outing(-7 * MIN) })).solo).toBe('grace')
	})
})

describe('unreadByAsset', () => {
	it('sums the unread of Moyen fils only', () => {
		const map = unreadByAsset([
			{ targetType: 'asset', targetAssetId: 'a1', unreadCount: 2 },
			{ targetType: 'asset', targetAssetId: 'a2', unreadCount: 0 },
			{ targetType: 'team', targetAssetId: null, unreadCount: 4 },
			{ targetType: 'operation', targetAssetId: null, unreadCount: 1 },
		])
		expect([...map]).toEqual([['a1', 2]])
	})
})
