import type { OperationRole, OrganizationRole } from '@faufil/domain'

import { visibleAddress } from '@/lib/member-address'
import { normalizeSearch } from '@/lib/moyen-filter'

import type { ParsedQuery } from './parse-query'

// Which line each person gets in « Ajouter des personnes », and which action it
// offers. Pure: the window only renders what this returns (capture 16 lists the cases).

const INVITATION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export type RowAction = 'add' | 'assign' | 'invite' | 'resend'
export type FailReason = 'sendFailed' | 'offline' | 'trialLimit' | 'quota' | 'refused' | 'other'
export type RowStatus =
	| { state: 'pending'; verb: 'add' | 'send' }
	| { state: 'failed'; reason: FailReason; retry: RowAction }

export type RowDetail =
	| { kind: 'email'; email: string }
	| { kind: 'agentRole'; role: OrganizationRole | null } // Never an Agent's address
	| { kind: 'inOperation' }
	| { kind: 'onAsset'; assetName: string; hidden: boolean }
	| { kind: 'notInOperation' }
	| { kind: 'organizationInvitation' }
	| { kind: 'invitationSent'; date: Date; role: OperationRole | null }
	| { kind: 'invitationExpired'; date: Date }
	| { kind: 'invalid' }
	| { kind: 'incomplete' }
	| { kind: 'self' }
	| { kind: 'pending'; verb: 'add' | 'send' }
	| { kind: 'failed'; reason: FailReason }

export interface PersonRow {
	key: string
	avatar: 'initials' | 'mail' | 'agent'
	image?: string | null // The photo of an 'initials' line
	title: string
	isAgent: boolean
	userId: string | null
	email: string | null
	detail: RowDetail
	// Shown after the detail when two lines carry the same name.
	disambiguation: string | null
	action: RowAction | 'retry' | null
	// What « Réessayer » runs again.
	retry: RowAction | null
	pending: boolean
	invitationId: string | null
	cancellable: boolean
}

export interface RowSection {
	key: 'organization' | 'invitations' | 'results'
	rows: PersonRow[]
}

interface Person {
	userId: string
	userName: string
	userEmail: string
	userImage?: string | null
	isAgent?: boolean
}
type OrganizationPerson = Person & { role?: OrganizationRole }
type OperationPerson = Person & { isPublicLinkService: boolean }
interface Invitation {
	id: string
	email: string
	role: OperationRole
	organizationId: string | null
	// A string over the wire.
	expiresAt: Date | string
}

export interface RowsInput {
	query: ParsedQuery
	me: { userId: string; email: string }
	myOrganizationId: string | null
	isAdmin: boolean
	canAssign: boolean
	organizationMembers: readonly OrganizationPerson[]
	operationMembers: readonly OperationPerson[]
	operationInvitations: readonly Invitation[]
	organizationInvitationEmails: readonly string[]
	assignments: readonly { userId: string | null; assetId: string }[]
	assets: readonly { id: string; name: string }[]
	hiddenAssetIds: ReadonlySet<string>
	statuses: ReadonlyMap<string, RowStatus>
	now: Date
}

const userKey = (userId: string) => `user:${userId}`
const emailKey = (email: string) => `email:${email}`

function baseRow(key: string, title: string, detail: RowDetail): PersonRow {
	return {
		key,
		avatar: 'mail',
		title,
		isAgent: false,
		userId: null,
		email: null,
		detail,
		disambiguation: null,
		action: null,
		retry: null,
		pending: false,
		invitationId: null,
		cancellable: false,
	}
}

function personRow(person: Person, detail: RowDetail, action: RowAction | null): PersonRow {
	return {
		...baseRow(userKey(person.userId), person.userName, detail),
		avatar: person.isAgent ? 'agent' : 'initials',
		image: person.userImage ?? null,
		isAgent: person.isAgent === true,
		userId: person.userId,
		email: person.userEmail,
		action,
	}
}

// Overlays the progress or the failure of an action on its line.
function withStatus(row: PersonRow, status: RowStatus | undefined): PersonRow {
	if (!status) return row
	if (status.state === 'pending') {
		return { ...row, pending: true, detail: { kind: 'pending', verb: status.verb } }
	}
	const retryable = !['trialLimit', 'quota', 'refused'].includes(status.reason)
	return {
		...row,
		detail: { kind: 'failed', reason: status.reason },
		action: retryable ? 'retry' : null,
		retry: retryable ? status.retry : null,
		cancellable: false,
	}
}

function createResolver(input: RowsInput) {
	const lower = (email: string) => email.toLowerCase()
	const operationByEmail = new Map(
		input.operationMembers
			.filter((member) => !member.isPublicLinkService)
			.map((member) => [lower(member.userEmail), member]),
	)
	const operationUserIds = new Set(input.operationMembers.map((member) => member.userId))
	const organizationByEmail = new Map(
		input.organizationMembers
			.filter((member) => !operationUserIds.has(member.userId))
			.map((member) => [lower(member.userEmail), member]),
	)
	const invitationByEmail = new Map(
		input.operationInvitations.map((invitation) => [lower(invitation.email), invitation]),
	)
	const organizationInvited = new Set(input.organizationInvitationEmails.map(lower))
	const assetIdByUser = new Map(
		input.assignments.flatMap((a) => (a.userId ? [[a.userId, a.assetId] as const] : [])),
	)
	const assetNameById = new Map(input.assets.map((asset) => [asset.id, asset.name]))

	function operationMemberRow(member: Person): PersonRow {
		if (member.userId === input.me.userId) return personRow(member, { kind: 'self' }, null)
		const assetId = assetIdByUser.get(member.userId)
		if (assetId !== undefined) {
			const detail: RowDetail = {
				kind: 'onAsset',
				assetName: assetNameById.get(assetId) ?? '',
				hidden: input.hiddenAssetIds.has(assetId),
			}
			return personRow(member, detail, null)
		}
		return personRow(member, { kind: 'inOperation' }, input.canAssign ? 'assign' : null)
	}

	function organizationMemberRow(member: OrganizationPerson): PersonRow {
		const detail: RowDetail = member.isAgent
			? { kind: 'agentRole', role: member.role ?? null }
			: { kind: 'email', email: member.userEmail }
		return personRow(member, detail, 'add')
	}

	function invitationRow(invitation: Invitation): PersonRow {
		const manageable =
			input.isAdmin ||
			(input.myOrganizationId !== null &&
				invitation.organizationId === input.myOrganizationId &&
				invitation.role !== 'ADMIN')
		const expiresAt = new Date(invitation.expiresAt)
		const expired = expiresAt.getTime() < input.now.getTime()
		const detail: RowDetail = expired
			? { kind: 'invitationExpired', date: expiresAt }
			: {
					kind: 'invitationSent',
					date: new Date(expiresAt.getTime() - INVITATION_TTL_MS),
					role: invitation.role === 'MEMBER' ? null : invitation.role,
				}
		return {
			...baseRow(emailKey(lower(invitation.email)), lower(invitation.email), detail),
			email: lower(invitation.email),
			action: manageable ? 'resend' : null,
			invitationId: invitation.id,
			cancellable: manageable && !expired,
		}
	}

	function emailRow(email: string): PersonRow {
		const detail: RowDetail = organizationInvited.has(email)
			? { kind: 'organizationInvitation' }
			: { kind: 'notInOperation' }
		return { ...baseRow(emailKey(email), email, detail), email, action: 'invite' }
	}

	// One line per person: being in the Operation wins, then the Organization (its
	// « Ajouter » closes a pending invitation), then the invitation.
	function forEmail(email: string): PersonRow {
		if (email === lower(input.me.email)) {
			return { ...baseRow(emailKey(email), email, { kind: 'self' }), email }
		}
		const member = operationByEmail.get(email)
		if (member) return operationMemberRow(member)
		const colleague = organizationByEmail.get(email)
		if (colleague) return organizationMemberRow(colleague)
		const invitation = invitationByEmail.get(email)
		if (invitation) return invitationRow(invitation)
		return emailRow(email)
	}

	return {
		operationByEmail,
		organizationByEmail,
		invitationByEmail,
		organizationInvited,
		operationMemberRow,
		organizationMemberRow,
		invitationRow,
		forEmail,
	}
}

function byTitle(a: PersonRow, b: PersonRow): number {
	return a.title.localeCompare(b.title)
}

function emptySections(resolver: ReturnType<typeof createResolver>): RowSection[] {
	const colleagues = [...resolver.organizationByEmail.values()]
		.map(resolver.organizationMemberRow)
		.sort(byTitle)
	const taken = new Set([
		...resolver.organizationByEmail.keys(),
		...resolver.operationByEmail.keys(),
	])
	const invitations = [...resolver.invitationByEmail.keys()]
		.filter((email) => !taken.has(email))
		.map(resolver.forEmail)
	const invited = new Set(resolver.invitationByEmail.keys())
	const organizationOnly = [...resolver.organizationInvited]
		.filter((email) => !taken.has(email) && !invited.has(email))
		.map(resolver.forEmail)
	return [
		{ key: 'organization', rows: colleagues },
		{ key: 'invitations', rows: [...invitations, ...organizationOnly].sort(byTitle) },
	]
}

function nameSections(resolver: ReturnType<typeof createResolver>, text: string): RowSection[] {
	const needle = normalizeSearch(text)
	const matches = (...values: string[]) =>
		values.some((value) => normalizeSearch(value).includes(needle))
	const people = [...resolver.operationByEmail.values(), ...resolver.organizationByEmail.values()]
		.filter((person) => matches(person.userName, visibleAddress(person)))
		.map((person) => resolver.forEmail(person.userEmail.toLowerCase()))
	const known = new Set(people.map((row) => row.email))
	const addresses = [...resolver.invitationByEmail.keys(), ...resolver.organizationInvited]
		.filter((email) => !known.has(email) && matches(email))
		.map(resolver.forEmail)
	const unique = new Map([...people, ...addresses].map((row) => [row.key, row]))
	return [{ key: 'results', rows: [...unique.values()].sort(byTitle) }]
}

function addressSections(
	resolver: ReturnType<typeof createResolver>,
	query: Extract<ParsedQuery, { mode: 'addresses' }>,
): RowSection[] {
	const alone = query.entries.length === 1
	const rows = query.entries.map((entry) =>
		entry.valid
			? resolver.forEmail(entry.email)
			: {
					...baseRow(emailKey(entry.email), entry.email, {
						kind: alone ? 'incomplete' : 'invalid',
					}),
				},
	)
	return [{ key: 'results', rows }]
}

// Two people with the same name: their address tells them apart.
function disambiguate(sections: RowSection[]): RowSection[] {
	const counts = new Map<string, number>()
	for (const row of sections.flatMap((section) => section.rows)) {
		if (row.avatar !== 'mail') counts.set(row.title, (counts.get(row.title) ?? 0) + 1)
	}
	return sections.map((section) => ({
		...section,
		rows: section.rows.map((row) =>
			(counts.get(row.title) ?? 0) > 1 && row.detail.kind !== 'email' && !row.isAgent
				? { ...row, disambiguation: row.email }
				: row,
		),
	}))
}

export function personRows(input: RowsInput): RowSection[] {
	const resolver = createResolver(input)
	const { query } = input
	const sections =
		query.mode === 'empty'
			? emptySections(resolver)
			: query.mode === 'name'
				? nameSections(resolver, query.text)
				: addressSections(resolver, query)
	return disambiguate(sections).map((section) => ({
		...section,
		rows: section.rows.map((row) => withStatus(row, input.statuses.get(row.key))),
	}))
}

// « Tout ajouter (N) »: the Organization's members still outside, Agents aside.
export function addAllCandidates(sections: RowSection[]): PersonRow[] {
	const organization = sections.find((section) => section.key === 'organization')
	return (organization?.rows ?? []).filter(
		(row) => row.action === 'add' && !row.isAgent && !row.pending,
	)
}

// The single button under a pasted list (« Ajouter 1 personne et en inviter 2 »).
export function bulkActions(sections: RowSection[]): { adds: PersonRow[]; invites: PersonRow[] } {
	const rows = sections.flatMap((section) => section.rows).filter((row) => !row.pending)
	return {
		adds: rows.filter((row) => row.action === 'add'),
		invites: rows.filter((row) => row.action === 'invite'),
	}
}
