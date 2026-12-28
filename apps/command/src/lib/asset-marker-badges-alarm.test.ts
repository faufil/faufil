import { describe, expect, it } from 'vitest'

import {
	type AssetMarkerBadgesInput,
	assetMarkerBadges,
	hasMarkerBadge,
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

describe('assetMarkerBadges: open Alerte (bottom left)', () => {
	const overdue = { nextCheckInDueAt: new Date(NOW - 7 * MIN), noNetworkUntil: null }

	it('shows nothing without an Alerte', () => {
		expect(assetMarkerBadges(input()).alarm).toBeNull()
	})

	it('signals a SOS without a Sortie en solo', () => {
		const badges = assetMarkerBadges(input({ alarm: 'sos' }))
		expect(badges.alarm).toBe('sos')
		expect(hasMarkerBadge(badges)).toBe(true)
	})

	it.each(['check_in_missed', 'no_movement', 'signal_lost'] as const)('signals %s', (alarm) => {
		expect(assetMarkerBadges(input({ alarm })).alarm).toBe(alarm)
	})

	it('takes the place of the Sortie en solo badge', () => {
		const badges = assetMarkerBadges(input({ soloOuting: overdue, alarm: 'sos' }))
		expect(badges.alarm).toBe('sos')
		expect(badges.solo).toBeNull()
	})

	it('keeps the messages and stale-position badges', () => {
		const old = new Date(NOW - 61 * MIN)
		const badges = assetMarkerBadges(input({ alarm: 'sos', unread: 2, lastCapturedAt: old }))
		expect(badges).toMatchObject({ alarm: 'sos', unread: 2, stale: 'danger' })
	})

	it('shows nothing while replaying', () => {
		expect(assetMarkerBadges(input({ alarm: 'sos', replay: true })).alarm).toBeNull()
	})
})
