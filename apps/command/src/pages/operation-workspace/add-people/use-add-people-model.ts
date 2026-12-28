import { useQuery } from '@tanstack/react-query'

import { useTRPC } from '@/lib/trpc'

import type { AssetRow, MemberRow } from '../dialogs'
import { parseQuery } from './parse-query'
import { addAllCandidates, bulkActions, personRows } from './person-rows'
import type { RowStatus } from './person-rows'

// What the window shows, from the workspace's lists and the caller's own
// Organization (its members and its pending invitations, read only while open).
export function useAddPeopleModel(input: {
	operationId: string
	myMembership: MemberRow
	isAdmin: boolean
	query: string
	statuses: ReadonlyMap<string, RowStatus>
	members: MemberRow[]
	activeAssignments: { userId: string | null; assetId: string }[]
	assets: AssetRow[]
	hiddenAssetIds: ReadonlySet<string>
}) {
	const trpc = useTRPC()
	const { operationId, myMembership } = input
	const myOrganizationId = myMembership.organizationId
	const organizationInput = { organizationId: myOrganizationId ?? '' }
	const organizationOptions = {
		meta: { suppressErrorToast: true },
		enabled: myOrganizationId !== null,
	}
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }))
	const { data: invitations = [] } = useQuery(
		trpc.operationInvitation.list.queryOptions({ operationId }),
	)
	const { data: colleagues = [] } = useQuery(
		trpc.organizationMember.list.queryOptions(organizationInput, organizationOptions),
	)
	const { data: organizationInvitations = [] } = useQuery(
		trpc.organizationInvitation.list.queryOptions(organizationInput, organizationOptions),
	)
	const closed = operation?.status === 'CLOSED'

	const parsed = parseQuery(input.query)
	const sections = personRows({
		query: parsed,
		me: { userId: myMembership.userId, email: myMembership.userEmail },
		myOrganizationId,
		isAdmin: input.isAdmin,
		canAssign: !closed,
		organizationMembers: myOrganizationId ? colleagues : [],
		operationMembers: input.members,
		operationInvitations: invitations,
		organizationInvitationEmails: organizationInvitations.map((invitation) => invitation.email),
		assignments: input.activeAssignments,
		assets: input.assets,
		hiddenAssetIds: input.hiddenAssetIds,
		statuses: input.statuses,
		now: new Date(),
	})
	const rows = sections.flatMap((section) => section.rows)

	// The crew's first names, beside each Moyen of « Affecter ».
	const nameById = new Map(input.members.map((member) => [member.userId, member.userName]))
	const crewByAsset = new Map<string, string[]>()
	for (const { userId, assetId } of input.activeAssignments) {
		const firstName = nameById.get(userId ?? '')?.split(' ')[0]
		if (firstName) crewByAsset.set(assetId, [...(crewByAsset.get(assetId) ?? []), firstName])
	}

	return {
		operationName: operation?.name ?? '',
		closed,
		parsed,
		sections,
		rows,
		bulk: bulkActions(sections),
		addAll: addAllCandidates(sections),
		invitesSomeone: rows.some((row) => row.action === 'invite' || row.retry === 'invite'),
		crewByAsset,
	}
}
