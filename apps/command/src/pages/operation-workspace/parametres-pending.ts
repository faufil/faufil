// What « À régler » derives from the workspace data, kept pure.

import { participantsOf } from './parametres-overview'

// « À régler » and « Inviter » are for who can change the settings, on an Operation
// that isn't closed.
export function canSetUp(ws: {
	canManageOps: boolean
	readOnly: boolean
	operation?: { status: string } | null
}): boolean {
	return ws.canManageOps && !ws.readOnly && ws.operation?.status !== 'CLOSED'
}

// « À régler »: only what is still missing, in this order.
export type PendingSetup = 'moyens' | 'participants' | 'zone' | 'sos' | 'responders' | 'admins'

interface PendingSetupInput {
	assets: readonly unknown[]
	members: { userId: string; role: string; isPublicLinkService: boolean; isAgent: boolean }[]
	invitations: readonly unknown[]
	// `undefined` while it loads: the line waits rather than flashing.
	responders: readonly unknown[] | undefined
	currentUserId: string | undefined
	operation: { perimeter: unknown; sosEnabled: boolean }
}

export function pendingSetup({
	assets,
	members,
	invitations,
	responders,
	currentUserId,
	operation,
}: PendingSetupInput): PendingSetup[] {
	const people = participantsOf(members)
	// The creator is always a member, so "a participant" means somebody else.
	const hasOthers = people.some((member) => member.userId !== currentUserId)
	// An Agent can't take over from the Admin, so it doesn't count as a second one.
	const admins = people.filter((member) => member.role === 'ADMIN' && !member.isAgent)
	const missing: Record<PendingSetup, boolean> = {
		moyens: assets.length === 0,
		participants: !hasOthers && invitations.length === 0,
		zone: !operation.perimeter,
		sos: !operation.sosEnabled,
		responders: responders !== undefined && responders.length === 0,
		admins: admins.length < 2,
	}
	return (Object.keys(missing) as PendingSetup[]).filter((id) => missing[id])
}
