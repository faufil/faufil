import { and, db, inArray, organizations } from '@faufil/db'
import { z } from 'zod'

import { type LiveOrganization, asLiveOrganization, isLiveOrganization } from './live-organization'

// The App Terrain shows the trial protections on an Operation whose owning
// Organization is on the TRIAL tier, the same rule as `operationJoinLink.get`.
export const trialFieldSchema = { trial: z.boolean() }

// Who invites, for an invitation received by email and accepted in the app: the
// invitation's Organization when it is still live, otherwise the one that owns the
// Operation. Null when neither is.
export const inviterFieldsSchema = {
	organizationName: z.string().nullable(),
	organizationLogoUrl: z.string().nullable(),
}

async function liveOrganizationsById(
	ids: readonly (string | null)[],
): Promise<Map<string, LiveOrganization>> {
	const wanted = [...new Set(ids.filter((id): id is string => id !== null))]
	if (wanted.length === 0) return new Map()
	const rows = await db
		.select()
		.from(organizations)
		.where(and(inArray(organizations.id, wanted), isLiveOrganization))
	const byId = new Map<string, LiveOrganization>()
	for (const row of rows) {
		const live = asLiveOrganization(row)
		if (live) byId.set(live.id, live)
	}
	return byId
}

function isTrialOwner(
	byId: Map<string, LiveOrganization>,
	owningOrganizationId: string | null,
): boolean {
	return owningOrganizationId !== null && byId.get(owningOrganizationId)?.tier === 'TRIAL'
}

// The predicate `operationMember.listMine` applies to each Operation's owning Organization.
export async function trialOwnerPredicate(
	owningOrganizationIds: readonly (string | null)[],
): Promise<(owningOrganizationId: string | null) => boolean> {
	const byId = await liveOrganizationsById(owningOrganizationIds)
	return (owningOrganizationId) => isTrialOwner(byId, owningOrganizationId)
}

export async function withInviterAndTrial<
	T extends { organizationId: string | null; owningOrganizationId: string | null },
>(
	rows: readonly T[],
): Promise<
	(Omit<T, 'owningOrganizationId'> & {
		organizationName: string | null
		organizationLogoUrl: string | null
		trial: boolean
	})[]
> {
	const byId = await liveOrganizationsById(
		rows.flatMap((row) => [row.organizationId, row.owningOrganizationId]),
	)
	return rows.map(({ owningOrganizationId, ...row }) => {
		const inviter =
			(row.organizationId ? byId.get(row.organizationId) : undefined) ??
			(owningOrganizationId ? byId.get(owningOrganizationId) : undefined)
		return {
			...row,
			organizationName: inviter?.name ?? null,
			organizationLogoUrl: inviter?.logoUrl ?? null,
			trial: isTrialOwner(byId, owningOrganizationId),
		}
	})
}
