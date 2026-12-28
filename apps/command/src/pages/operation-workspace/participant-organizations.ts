import { participantsOf } from './parametres-overview'

// The Organisation column only matters on a shared Operation. A Participant
// without an Organisation counts as one more origin.
export function hasSeveralOrganizations(
	members: { organizationId: string | null; isPublicLinkService: boolean }[],
): boolean {
	return new Set(participantsOf(members).map((member) => member.organizationId)).size > 1
}
