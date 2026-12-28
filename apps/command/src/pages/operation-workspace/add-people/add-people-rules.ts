import type { JoinLinkRole, OperationRole } from '@faufil/domain'

// The small rules of « Affecter » and « QR code ou lien », kept pure.

// « Nouveau moyen à son nom »: the person's Organization when the caller can manage
// it, otherwise the caller's own (the server refuses another one to an Éditeur).
export function temporaryAssetOrganization(
	members: readonly { userId: string; organizationId: string | null }[],
	userId: string,
	caller: {
		isAdmin: boolean
		myOrganizationId: string | null | undefined
		fallbackOrganizationId: string
	},
): string {
	const memberOrganizationId = members.find((m) => m.userId === userId)?.organizationId
	if (
		memberOrganizationId &&
		(caller.isAdmin || memberOrganizationId === caller.myOrganizationId)
	) {
		return memberOrganizationId
	}
	return caller.myOrganizationId ?? caller.fallbackOrganizationId
}

// An Éditeur only sees his Organization's Moyens; the server refuses the others.
export function assignableAssets<T extends { organizationId: string }>(
	assets: readonly T[],
	caller: { isAdmin: boolean; myOrganizationId: string | null },
): T[] {
	return caller.isAdmin
		? [...assets]
		: assets.filter((a) => a.organizationId === caller.myOrganizationId)
}

export interface JoinLinkChoice {
	role: JoinLinkRole
	organizationId: string | null
	attachToOrganization: boolean
}

// A join link is never Admin, and an Observateur has no Organization.
export function joinLinkChoice(settings: {
	role: OperationRole
	organizationId: string | null
	attachToOrganization: boolean
}): JoinLinkChoice {
	const role = settings.role === 'ADMIN' ? 'MEMBER' : settings.role
	if (role === 'OBSERVER') return { role, organizationId: null, attachToOrganization: false }
	return {
		role,
		organizationId: settings.organizationId,
		attachToOrganization: settings.attachToOrganization,
	}
}

// An active link with the same Organization, role and box is shown again, not doubled.
export function findReusableJoinLink<T extends JoinLinkChoice & { revokedAt: unknown }>(
	links: readonly T[],
	choice: JoinLinkChoice,
): T | undefined {
	return links.find(
		(link) =>
			!link.revokedAt &&
			link.role === choice.role &&
			link.organizationId === choice.organizationId &&
			link.attachToOrganization === choice.attachToOrganization,
	)
}
