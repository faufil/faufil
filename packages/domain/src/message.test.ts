import { describe, expect, it } from 'vitest'

import {
	type MessageAudienceTarget,
	canReadMessage,
	canWriteMessage,
	createMessageInputSchema,
} from './message'

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const ORG_ID = '22222222-2222-2222-2222-222222222222'
const OTHER_ORG_ID = '33333333-3333-3333-3333-333333333333'
const TEAM_ID = '44444444-4444-4444-4444-444444444444'
const OTHER_TEAM_ID = '55555555-5555-5555-5555-555555555555'
const ASSET_ID = '66666666-6666-6666-6666-666666666666'
const OTHER_ASSET_ID = '77777777-7777-7777-7777-777777777777'

const operationTarget: MessageAudienceTarget = {
	targetType: 'operation',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
	ownerOrganizationId: null,
}
const organizationTarget: MessageAudienceTarget = {
	targetType: 'organization',
	targetOrganizationId: ORG_ID,
	targetTeamId: null,
	targetAssetId: null,
	ownerOrganizationId: ORG_ID,
}
const teamTarget: MessageAudienceTarget = {
	targetType: 'team',
	targetOrganizationId: null,
	targetTeamId: TEAM_ID,
	targetAssetId: null,
	ownerOrganizationId: ORG_ID,
}
const assetTarget: MessageAudienceTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: ASSET_ID,
	ownerOrganizationId: ORG_ID,
}

// The audience derives from (target, role), no
// standalone visibility attribute (that design is gone). One pure function,
// shared by the router's `threads`/`list`, `recipients`, and the field's
// merged realtime channel, so the three can't independently drift.
describe('canReadMessage (audience table)', () => {
	it('an Admin reads every fil regardless of target, org, team or asset', () => {
		const admin = { role: 'ADMIN' as const, organizationId: null, teamId: null, assetId: null }
		expect(canReadMessage(operationTarget, admin)).toBe(true)
		expect(canReadMessage(organizationTarget, admin)).toBe(true)
		expect(canReadMessage(teamTarget, admin)).toBe(true)
		expect(canReadMessage(assetTarget, admin)).toBe(true)
	})

	it('the "operation" fil ("Tous") is readable by anyone with an Operation Role', () => {
		const fieldMember = {
			role: 'MEMBER' as const,
			organizationId: null,
			teamId: null,
			assetId: null,
		}
		expect(canReadMessage(operationTarget, fieldMember)).toBe(true)
	})

	it('the "organization" fil is readable only by a reader of that same Organization', () => {
		const sameOrg = { role: 'MEMBER' as const, organizationId: ORG_ID, teamId: null, assetId: null }
		const otherOrg = {
			role: 'MEMBER' as const,
			organizationId: OTHER_ORG_ID,
			teamId: null,
			assetId: null,
		}
		expect(canReadMessage(organizationTarget, sameOrg)).toBe(true)
		expect(canReadMessage(organizationTarget, otherOrg)).toBe(false)
	})

	it("an Éditeur/Observateur reaches every team/asset fil of their own Organization ('son Organisation')", () => {
		const editor = { role: 'EDITOR' as const, organizationId: ORG_ID, teamId: null, assetId: null }
		const observer = {
			role: 'OBSERVER' as const,
			organizationId: ORG_ID,
			teamId: null,
			assetId: null,
		}
		expect(canReadMessage(teamTarget, editor)).toBe(true)
		expect(canReadMessage(assetTarget, editor)).toBe(true)
		expect(canReadMessage(teamTarget, observer)).toBe(true)
		expect(canReadMessage(assetTarget, observer)).toBe(true)
	})

	it("an Éditeur of a *different* Organization does not reach this Organization's team/asset fils", () => {
		const otherEditor = {
			role: 'EDITOR' as const,
			organizationId: OTHER_ORG_ID,
			teamId: null,
			assetId: null,
		}
		expect(canReadMessage(teamTarget, otherEditor)).toBe(false)
		expect(canReadMessage(assetTarget, otherEditor)).toBe(false)
	})

	it("a field Membre only reaches their own Team's fil, not a sibling Team's — sharing the Organization is not enough", () => {
		const crewOfTeam = {
			role: 'MEMBER' as const,
			organizationId: ORG_ID,
			teamId: TEAM_ID,
			assetId: ASSET_ID,
		}
		const crewOfOtherTeam = {
			role: 'MEMBER' as const,
			organizationId: ORG_ID,
			teamId: OTHER_TEAM_ID,
			assetId: OTHER_ASSET_ID,
		}
		expect(canReadMessage(teamTarget, crewOfTeam)).toBe(true)
		expect(canReadMessage(teamTarget, crewOfOtherTeam)).toBe(false)
	})

	it("a field Membre only reaches their own Asset's fil, not a sibling Asset's", () => {
		const crewOfAsset = {
			role: 'MEMBER' as const,
			organizationId: ORG_ID,
			teamId: TEAM_ID,
			assetId: ASSET_ID,
		}
		const crewOfOtherAsset = {
			role: 'MEMBER' as const,
			organizationId: ORG_ID,
			teamId: TEAM_ID,
			assetId: OTHER_ASSET_ID,
		}
		expect(canReadMessage(assetTarget, crewOfAsset)).toBe(true)
		expect(canReadMessage(assetTarget, crewOfOtherAsset)).toBe(false)
	})

	it('a Membre with no active Assignment and no Organization reads only "Tous"', () => {
		const unassigned = {
			role: 'MEMBER' as const,
			organizationId: null,
			teamId: null,
			assetId: null,
		}
		expect(canReadMessage(operationTarget, unassigned)).toBe(true)
		expect(canReadMessage(organizationTarget, unassigned)).toBe(false)
		expect(canReadMessage(teamTarget, unassigned)).toBe(false)
		expect(canReadMessage(assetTarget, unassigned)).toBe(false)
	})
})

// The field's write table, made executable: three fixed
// channels (own Moyen, own Équipe, "Tous"), no citation-widened audience —
// "Répondre" no longer decides anything.
describe('canWriteMessage (write table)', () => {
	const admin = {
		role: 'ADMIN' as const,
		organizationId: null,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
	const editorOwnOrg = {
		role: 'EDITOR' as const,
		organizationId: ORG_ID,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
	const editorOtherOrg = {
		role: 'EDITOR' as const,
		organizationId: OTHER_ORG_ID,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
	const assignedMember = {
		role: 'MEMBER' as const,
		organizationId: ORG_ID,
		teamId: TEAM_ID,
		assetId: ASSET_ID,
		hasActiveAssignment: true,
	}
	const assignedActeur = {
		role: 'ACTEUR' as const,
		organizationId: ORG_ID,
		teamId: TEAM_ID,
		assetId: ASSET_ID,
		hasActiveAssignment: true,
	}
	// A Moyen with no Équipe (the attachment is optional) has no
	// "Mon équipe" channel to write into.
	const teamlessMember = {
		role: 'MEMBER' as const,
		organizationId: ORG_ID,
		teamId: null,
		assetId: ASSET_ID,
		hasActiveAssignment: true,
	}
	const unassignedMember = {
		role: 'MEMBER' as const,
		organizationId: ORG_ID,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
	const observer = {
		role: 'OBSERVER' as const,
		organizationId: ORG_ID,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}

	it('Admin Opération writes into any fil of the Opération', () => {
		expect(canWriteMessage(operationTarget, admin)).toBe(true)
		expect(canWriteMessage(organizationTarget, admin)).toBe(true)
		expect(canWriteMessage(teamTarget, admin)).toBe(true)
		expect(canWriteMessage(assetTarget, admin)).toBe(true)
	})

	it("Éditeur writes into their own Organization's organization/team/asset fils, never 'operation'", () => {
		expect(canWriteMessage(operationTarget, editorOwnOrg)).toBe(false)
		expect(canWriteMessage(organizationTarget, editorOwnOrg)).toBe(true)
		expect(canWriteMessage(teamTarget, editorOwnOrg)).toBe(true)
		expect(canWriteMessage(assetTarget, editorOwnOrg)).toBe(true)
	})

	it("Éditeur cannot write into another Organization's fils", () => {
		expect(canWriteMessage(organizationTarget, editorOtherOrg)).toBe(false)
		expect(canWriteMessage(teamTarget, editorOtherOrg)).toBe(false)
		expect(canWriteMessage(assetTarget, editorOtherOrg)).toBe(false)
	})

	it("a Membre/Acteur with an active Assignment writes into their own Moyen, their own Équipe, and 'Tous'", () => {
		expect(canWriteMessage(assetTarget, assignedMember)).toBe(true)
		expect(canWriteMessage(teamTarget, assignedMember)).toBe(true)
		expect(canWriteMessage(operationTarget, assignedMember)).toBe(true)

		expect(canWriteMessage(assetTarget, assignedActeur)).toBe(true)
		expect(canWriteMessage(teamTarget, assignedActeur)).toBe(true)
		expect(canWriteMessage(operationTarget, assignedActeur)).toBe(true)
	})

	it('a Membre/Acteur never writes into an Organization fil, even their own', () => {
		expect(canWriteMessage(organizationTarget, assignedMember)).toBe(false)
	})

	it('a Membre/Acteur with an active Assignment cannot write into a sibling Moyen fil', () => {
		const otherAssetTarget: MessageAudienceTarget = {
			...assetTarget,
			targetAssetId: OTHER_ASSET_ID,
		}
		expect(canWriteMessage(otherAssetTarget, assignedMember)).toBe(false)
	})

	it("a Membre/Acteur with an active Assignment cannot write into another Équipe's fil", () => {
		const otherTeamTarget: MessageAudienceTarget = { ...teamTarget, targetTeamId: OTHER_TEAM_ID }
		expect(canWriteMessage(otherTeamTarget, assignedMember)).toBe(false)
	})

	it('a Membre on a Moyen with no Équipe has no "Mon équipe" fil, but keeps Moyen and Tous', () => {
		expect(canWriteMessage(teamTarget, teamlessMember)).toBe(false)
		expect(canWriteMessage(assetTarget, teamlessMember)).toBe(true)
		expect(canWriteMessage(operationTarget, teamlessMember)).toBe(true)
	})

	it('a Membre/Acteur with no active Assignment writes nowhere', () => {
		expect(canWriteMessage(operationTarget, unassignedMember)).toBe(false)
		expect(canWriteMessage(organizationTarget, unassignedMember)).toBe(false)
		expect(canWriteMessage(teamTarget, unassignedMember)).toBe(false)
		expect(canWriteMessage(assetTarget, unassignedMember)).toBe(false)
	})

	it('an Observateur writes nowhere', () => {
		expect(canWriteMessage(operationTarget, observer)).toBe(false)
		expect(canWriteMessage(organizationTarget, observer)).toBe(false)
		expect(canWriteMessage(teamTarget, observer)).toBe(false)
		expect(canWriteMessage(assetTarget, observer)).toBe(false)
	})
})

// The position a field message carries, and its own capture
// timestamp, distinct from `createdAt`.
describe('createMessageInputSchema — position', () => {
	const base = {
		operationId: OPERATION_ID,
		targetType: 'asset' as const,
		targetAssetId: ASSET_ID,
		text: 'Bien reçu',
	}

	// Same `z.coerce.date()` wire concern packages/domain/src/position.test.ts
	// already covers for `positionReportInputSchema`: no superjson transformer
	// on tRPC, so a client `Date` arrives as an ISO string,
	// not a `Date` instance — `createCaller` alone never proves this.
	it('coerces a wire-serialized capturedAt string back into a Date', () => {
		const parsed = createMessageInputSchema.parse({
			...base,
			lat: 44.1,
			lon: 5.2,
			capturedAt: '2026-08-25T10:04:00.000Z',
		})

		expect(parsed.capturedAt).toEqual(new Date('2026-08-25T10:04:00.000Z'))
	})

	it('accepts all three of lat/lon/capturedAt together', () => {
		expect(() =>
			createMessageInputSchema.parse({
				...base,
				lat: 44.1,
				lon: 5.2,
				capturedAt: new Date(),
			}),
		).not.toThrow()
	})

	it('accepts none of the three (a PC message, or one written in Pause)', () => {
		expect(() => createMessageInputSchema.parse(base)).not.toThrow()
	})

	it('rejects lat without lon/capturedAt — never a partial position', () => {
		expect(() => createMessageInputSchema.parse({ ...base, lat: 44.1 })).toThrow()
	})

	it('rejects capturedAt without lat/lon', () => {
		expect(() => createMessageInputSchema.parse({ ...base, capturedAt: new Date() })).toThrow()
	})
})

// free-text `text` had no `.max()`.
describe('createMessageInputSchema — text length bound', () => {
	it('rejects an absurdly long message body', () => {
		expect(() =>
			createMessageInputSchema.parse({
				operationId: OPERATION_ID,
				targetType: 'asset',
				targetAssetId: ASSET_ID,
				text: 'x'.repeat(100_000),
			}),
		).toThrow()
	})
})
