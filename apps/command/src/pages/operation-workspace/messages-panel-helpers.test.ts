import { describe, expect, it } from 'vitest'

import {
	assetThreadTarget,
	canWriteThread,
	clampComposerHeightPx,
	formatMessageTime,
	isFromField,
	resolveLockedReason,
	resolveMessagePositionDisplay,
	resolveOwnerOrganizationId,
	sameThreadTarget,
	shouldSendOnKeyDown,
	teamThreadTarget,
	toThreadInputFields,
} from './messages-panel-helpers'

const ALL = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const ORG = {
	targetType: 'organization' as const,
	targetOrganizationId: 'org-1',
	targetTeamId: null,
	targetAssetId: null,
}
const TEAM = {
	targetType: 'team' as const,
	targetOrganizationId: null,
	targetTeamId: 'team-1',
	targetAssetId: null,
}
const ASSET = {
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

describe('resolveOwnerOrganizationId', () => {
	const teams = [{ id: 'team-1', organizationId: 'org-team' }]
	const assets = [{ id: 'asset-1', organizationId: 'org-asset' }]

	it("returns the target's own organizationId for an organization target", () => {
		expect(resolveOwnerOrganizationId(ORG, teams, assets)).toBe('org-1')
	})

	it("resolves a team target's owner via the teams list", () => {
		expect(resolveOwnerOrganizationId(TEAM, teams, assets)).toBe('org-team')
	})

	it("resolves an asset target's owner via the assets list", () => {
		expect(resolveOwnerOrganizationId(ASSET, teams, assets)).toBe('org-asset')
	})

	it('returns null for the operation target (no owner)', () => {
		expect(resolveOwnerOrganizationId(ALL, teams, assets)).toBeNull()
	})

	it('returns null when the team/asset is not found (e.g. stale reference)', () => {
		expect(resolveOwnerOrganizationId(TEAM, [], assets)).toBeNull()
		expect(resolveOwnerOrganizationId(ASSET, teams, [])).toBeNull()
	})
})

describe('sameThreadTarget', () => {
	it('is true for two targets with identical fields', () => {
		expect(sameThreadTarget(TEAM, { ...TEAM })).toBe(true)
	})

	it('is false when targetType differs', () => {
		expect(sameThreadTarget(ALL, ORG)).toBe(false)
	})

	it('is false when the same targetType points at a different id', () => {
		expect(sameThreadTarget(ASSET, { ...ASSET, targetAssetId: 'asset-2' })).toBe(false)
	})

	it('treats null and null as equal (both "no selection")', () => {
		expect(sameThreadTarget(null, null)).toBe(true)
	})

	it('treats null vs a real target as different', () => {
		expect(sameThreadTarget(null, ALL)).toBe(false)
		expect(sameThreadTarget(ALL, null)).toBe(false)
	})
})

describe('toThreadInputFields', () => {
	it('turns the null target ids the threads/list output carries into undefined for the write schema', () => {
		expect(toThreadInputFields(ASSET)).toEqual({
			targetType: 'asset',
			targetOrganizationId: undefined,
			targetTeamId: undefined,
			targetAssetId: 'asset-1',
		})
	})

	it('leaves every field undefined for the operation target', () => {
		expect(toThreadInputFields(ALL)).toEqual({
			targetType: 'operation',
			targetOrganizationId: undefined,
			targetTeamId: undefined,
			targetAssetId: undefined,
		})
	})
})

describe('resolveLockedReason', () => {
	it('returns null (unlocked) when the caller can write', () => {
		expect(resolveLockedReason('EDITOR', true, true)).toBeNull()
	})

	it("returns 'observer' for an Observateur, who never writes anywhere", () => {
		expect(resolveLockedReason('OBSERVER', false, false)).toBe('observer')
	})

	it("returns 'noAssignment' for a field Membre/Acteur with no active Assignment", () => {
		expect(resolveLockedReason('MEMBER', false, false)).toBe('noAssignment')
		expect(resolveLockedReason('ACTEUR', false, false)).toBe('noAssignment')
	})

	it("returns the generic 'notWritable' reason for any other role that can't write this thread", () => {
		expect(resolveLockedReason('EDITOR', false, false)).toBe('notWritable')
		// A Membre with an active Assignment but viewing a fil that isn't their own
		// Moyen's — the "no Assignment" wording would be misleading here.
		expect(resolveLockedReason('MEMBER', true, false)).toBe('notWritable')
	})
})

describe('assetThreadTarget / teamThreadTarget', () => {
	it('builds the exact asset target shape the write/read paths expect', () => {
		expect(assetThreadTarget('asset-1')).toEqual(ASSET)
	})

	it('builds the exact team target shape the write/read paths expect', () => {
		expect(teamThreadTarget('team-1')).toEqual(TEAM)
	})
})

describe('isFromField', () => {
	// The bug: bubble alignment used to be re-derived client-side from a
	// separately loaded members list, which could still be mid-fetch on a
	// message's first render (hydrated from `message.list`) while a later
	// realtime-triggered refetch of the very same query saw the fully-loaded
	// map — the same author's messages then disagreed on which side to render.
	// `isFromField` now reads straight off `isDescending`, which both a
	// message hydrated from the initial `message.list` call and one that
	// arrives after a `message.created`-triggered refetch carry identically
	// (one query, one server-computed field) — so the two hydration paths
	// can no longer disagree.

	it('is false (PC side) for a descending message, hydrated from the initial list load', () => {
		expect(isFromField({ isDescending: true })).toBe(false)
	})

	it('is true (field side) for an ascending message, hydrated from the initial list load', () => {
		expect(isFromField({ isDescending: false })).toBe(true)
	})

	it('agrees with itself after a realtime-triggered refetch of the same message', () => {
		const hydratedFromApi = { isDescending: true }
		const hydratedAfterRealtimeRefetch = { isDescending: true }
		expect(isFromField(hydratedFromApi)).toBe(isFromField(hydratedAfterRealtimeRefetch))
	})
})

describe('canWriteThread', () => {
	const admin = {
		role: 'ADMIN' as const,
		organizationId: 'org-1',
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
	const observer = {
		role: 'OBSERVER' as const,
		organizationId: 'org-1',
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}

	it('returns false with no identity at all (not yet a resolved member)', () => {
		expect(canWriteThread(null, ASSET, 'org-1')).toBe(false)
	})

	it('defers to canWriteMessage for a resolved identity', () => {
		expect(canWriteThread(admin, ASSET, 'org-1')).toBe(true)
		expect(canWriteThread(observer, ASSET, 'org-1')).toBe(false)
	})
})

describe('shouldSendOnKeyDown', () => {
	it('sends on a bare Entrée', () => {
		expect(shouldSendOnKeyDown('Enter', false)).toBe(true)
	})

	it('does not send on Maj+Entrée — that inserts a newline instead', () => {
		expect(shouldSendOnKeyDown('Enter', true)).toBe(false)
	})

	it('ignores every other key regardless of Maj', () => {
		expect(shouldSendOnKeyDown('a', false)).toBe(false)
		expect(shouldSendOnKeyDown('Tab', true)).toBe(false)
	})
})

describe('resolveMessagePositionDisplay', () => {
	it('shows the captured-at time for a positioned message', () => {
		expect(
			resolveMessagePositionDisplay(
				{ lat: 44.1, lon: 5.2, capturedAt: '2026-08-27T10:01:00.000Z' },
				true,
			),
		).toEqual({ kind: 'positioned', capturedAt: '2026-08-27T10:01:00.000Z' })
	})

	// A field message written in Pause carries no position, silently
	// stripped server-side regardless of what the client sent. The silence is
	// rendered legible here rather than left to read as "position just missing".
	it('flags a field message with no position, distinct from simply omitting it', () => {
		expect(resolveMessagePositionDisplay({ lat: null, lon: null, capturedAt: null }, true)).toEqual(
			{ kind: 'noPosition' },
		)
	})

	// A PC message never carries a position — flagging every single
	// one as "sans position" would be noise, not information, since it's never
	// otherwise expected to have one.
	it('renders nothing for a PC message with no position — expected, not noteworthy', () => {
		expect(
			resolveMessagePositionDisplay({ lat: null, lon: null, capturedAt: null }, false),
		).toEqual({ kind: 'none' })
	})
})

describe('formatMessageTime (shared by the panel and the map bubble)', () => {
	it('formats the same instant identically whether given a Date or its ISO string', () => {
		const asDate = new Date('2026-08-27T10:01:00.000Z')
		expect(formatMessageTime(asDate, 'fr')).toBe(formatMessageTime(asDate.toISOString(), 'fr'))
	})
})

describe('clampComposerHeightPx', () => {
	it('grows with the content below the cap', () => {
		expect(clampComposerHeightPx(60, 144)).toBe(60)
	})

	it('caps at the max height once the content grows past it', () => {
		expect(clampComposerHeightPx(400, 144)).toBe(144)
	})

	it('exactly at the cap stays uncapped', () => {
		expect(clampComposerHeightPx(144, 144)).toBe(144)
	})
})
