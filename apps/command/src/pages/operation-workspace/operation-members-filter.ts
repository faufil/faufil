// What the Participants table (design-refs/1602, op-02) derives from the
// workspace data, kept pure.
import type { OperationRole } from '@faufil/domain'

import { visibleAddress } from '@/lib/member-address'
import { normalizeSearch } from '@/lib/moyen-filter'

import { participantsOf } from './parametres-overview'

export const OPERATION_ROLE_ORDER: readonly OperationRole[] = [
	'ADMIN',
	'EDITOR',
	'MEMBER',
	'ACTEUR',
	'OBSERVER',
]

export interface ParticipantInput {
	userId: string
	userName: string
	userEmail: string
	role: OperationRole
	organizationId: string | null
	isPublicLinkService: boolean
	isAgent?: boolean // An Agent's technical address is never searched
}

export interface ParticipantMoyen {
	assetId: string
	assetName: string
}

export interface ParticipantLookups {
	organizationName: (organizationId: string | null) => string | null
	moyenOf: (userId: string) => ParticipantMoyen | null
}

export interface ParticipantFilter {
	query: string
	// null = « Tous les rôles ».
	role: OperationRole | null
}

// Public-link service accounts out; then the role filter and the text search (name,
// e-mail, Organisation, Moyen, ignoring accents and case); Admins first down to
// Observers, by name within a role.
export function sortAndFilterParticipants<T extends ParticipantInput>(
	members: T[],
	filter: ParticipantFilter,
	lookups: ParticipantLookups,
): T[] {
	const needle = normalizeSearch(filter.query)
	const matchesText = (member: T) =>
		normalizeSearch(
			[
				member.userName,
				visibleAddress(member),
				lookups.organizationName(member.organizationId) ?? '',
				lookups.moyenOf(member.userId)?.assetName ?? '',
			].join(' '),
		).includes(needle)
	return participantsOf(members)
		.filter((member) => filter.role === null || member.role === filter.role)
		.filter((member) => needle === '' || matchesText(member))
		.sort(
			(a, b) =>
				OPERATION_ROLE_ORDER.indexOf(a.role) - OPERATION_ROLE_ORDER.indexOf(b.role) ||
				a.userName.localeCompare(b.userName),
		)
}

// Mirrors requireCanManageOperationMember server-side: an Admin manages anyone; an
// Editor only members of their own Organisation who aren't Admin themselves.
export function canManageParticipant(
	me: { role: OperationRole; organizationId: string | null } | null,
	member: { role: OperationRole; organizationId: string | null },
): boolean {
	if (me?.role === 'ADMIN') return true
	return (
		me?.role === 'EDITOR' && me.organizationId === member.organizationId && member.role !== 'ADMIN'
	)
}
