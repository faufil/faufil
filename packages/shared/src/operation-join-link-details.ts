import { db, eq, operationJoinLinks, operations } from '@faufil/db'
import { type JoinLinkRole, operationJoinLinkSchema } from '@faufil/domain'
import { z } from 'zod'

import { findLiveOrganization } from './live-organization'

// `operationJoinLink.get`: what the App Terrain shows before someone joins. The route
// is public (holding the link is the authorization), so it carries nothing
// beyond what that screen needs.
export const joinLinkDetailsSchema = operationJoinLinkSchema.extend({
	operationName: z.string(),
	organizationName: z.string().nullable(),
	// The link Organization's logo. Null without one, or once it is deleted.
	organizationLogoUrl: z.string().nullable(),
	// Who invites when the link has no live Organization: the one that owns
	// the Operation. Null otherwise, so the screen only reads one pair.
	owningOrganizationName: z.string().nullable(),
	owningOrganizationLogoUrl: z.string().nullable(),
	// The owning Organization is on the TRIAL tier.
	trial: z.boolean(),
	// Separate from `revokedAt` so the screen shows "no longer valid" on open.
	operationClosed: z.boolean(),
})

export async function getJoinLinkDetails(
	id: string,
): Promise<z.infer<typeof joinLinkDetailsSchema> | null> {
	const [link] = await db.select().from(operationJoinLinks).where(eq(operationJoinLinks.id, id))
	if (!link) return null

	const [operation] = await db.select().from(operations).where(eq(operations.id, link.operationId))
	if (!operation) return null

	const linkOrganization = link.organizationId
		? await findLiveOrganization(link.organizationId)
		: null
	const owningOrganization = operation.owningOrganizationId
		? await findLiveOrganization(operation.owningOrganizationId)
		: null
	const inviterFallback = linkOrganization ? null : owningOrganization

	return {
		...link,
		role: link.role as JoinLinkRole,
		operationName: operation.name,
		organizationName: linkOrganization?.name ?? null,
		organizationLogoUrl: linkOrganization?.logoUrl ?? null,
		owningOrganizationName: inviterFallback?.name ?? null,
		owningOrganizationLogoUrl: inviterFallback?.logoUrl ?? null,
		trial: owningOrganization?.tier === 'TRIAL',
		operationClosed: operation.status === 'CLOSED',
	}
}
