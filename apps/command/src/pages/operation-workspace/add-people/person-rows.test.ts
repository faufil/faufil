import { describe, expect, it } from 'vitest'

import { parseQuery } from './parse-query'
import {
	type PersonRow,
	type RowStatus,
	type RowsInput,
	addAllCandidates,
	bulkActions,
	personRows,
} from './person-rows'

const ORG = '00000000-0000-4000-8000-000000000001'
const OTHER_ORG = '00000000-0000-4000-8000-000000000002'
const NOW = new Date('2026-12-24T10:00:00Z')
const DAY = 24 * 60 * 60 * 1000

const nora = { userId: 'nora', userName: 'Nora Sadi', userEmail: 'nora.sadi@example.org' }
const rose = { userId: 'rose', userName: 'Rose Amblard', userEmail: 'rose@example.org' }
const marion = { userId: 'marion', userName: 'Marion Peyre', userEmail: 'marion@example.org' }
const me = { userId: 'claire', userName: 'Claire Vernet', userEmail: 'claire@example.org' }

function operationMember(person: typeof nora) {
	return { ...person, isPublicLinkService: false }
}

function input(overrides: Partial<RowsInput> & { text?: string } = {}): RowsInput {
	const { text = '', ...rest } = overrides
	return {
		query: parseQuery(text),
		me: { userId: me.userId, email: me.userEmail },
		myOrganizationId: ORG,
		isAdmin: false,
		canAssign: true,
		organizationMembers: [nora],
		operationMembers: [operationMember(me), operationMember(rose), operationMember(marion)],
		operationInvitations: [],
		organizationInvitationEmails: [],
		assignments: [{ userId: 'marion', assetId: 'laval' }],
		assets: [{ id: 'laval', name: 'Binôme Laval' }],
		hiddenAssetIds: new Set(),
		statuses: new Map(),
		now: NOW,
		...rest,
	}
}

function rows(data: RowsInput): PersonRow[] {
	return personRows(data).flatMap((section) => section.rows)
}

function only(data: RowsInput): PersonRow {
	const all = rows(data)
	expect(all).toHaveLength(1)
	return all[0] as PersonRow
}

const invitation = (
	email: string,
	extra: Partial<RowsInput['operationInvitations'][number]> = {},
) => ({
	id: `inv-${email}`,
	email,
	role: 'MEMBER' as const,
	organizationId: ORG,
	expiresAt: new Date(NOW.getTime() + 27 * DAY),
	...extra,
})

describe('personRows: one line per case of capture 16', () => {
	it('Organization member outside the Operation: their address, « Ajouter »', () => {
		const row = only(input({ text: 'nora.sadi@example.org' }))
		expect(row).toMatchObject({
			title: 'Nora Sadi',
			avatar: 'initials',
			detail: { kind: 'email', email: 'nora.sadi@example.org' },
			action: 'add',
		})
	})

	it('in the Operation without a Moyen: « Affecter »', () => {
		const row = only(input({ text: 'rose@example.org' }))
		expect(row).toMatchObject({ detail: { kind: 'inOperation' }, action: 'assign' })
	})

	it('on a Moyen: its name, no action', () => {
		const row = only(input({ text: 'marion@example.org' }))
		expect(row).toMatchObject({
			detail: { kind: 'onAsset', assetName: 'Binôme Laval', hidden: false },
			action: null,
		})
	})

	it('on a Moyen hidden by a filter: says so', () => {
		const row = only(input({ text: 'marion@example.org', hiddenAssetIds: new Set(['laval']) }))
		expect(row.detail).toMatchObject({ kind: 'onAsset', hidden: true })
	})

	it('unknown address: « Pas encore dans l’opération », « Inviter »', () => {
		const row = only(input({ text: 'alex.morel@example.org' }))
		expect(row).toMatchObject({
			avatar: 'mail',
			title: 'alex.morel@example.org',
			detail: { kind: 'notInOperation' },
			action: 'invite',
		})
	})

	it('invited to the Organization only: « Invitation dans X en attente », « Inviter »', () => {
		const row = only(
			input({ text: 'ines@example.org', organizationInvitationEmails: ['ines@example.org'] }),
		)
		expect(row).toMatchObject({ detail: { kind: 'organizationInvitation' }, action: 'invite' })
	})

	it('already invited: the send date is expiresAt minus 30 days, « Renvoyer » and ×', () => {
		const row = only(
			input({ text: 'lucas@example.org', operationInvitations: [invitation('lucas@example.org')] }),
		)
		expect(row).toMatchObject({ action: 'resend', cancellable: true })
		expect(row.detail).toEqual({
			kind: 'invitationSent',
			date: new Date(NOW.getTime() - 3 * DAY),
			role: null,
		})
	})

	it('already invited with another role than Membre: the role is shown', () => {
		const row = only(
			input({
				text: 'lucas@example.org',
				operationInvitations: [invitation('lucas@example.org', { role: 'EDITOR' })],
			}),
		)
		expect(row.detail).toMatchObject({ kind: 'invitationSent', role: 'EDITOR' })
	})

	it('expired invitation: « Invitation expirée le … », « Renvoyer », no ×', () => {
		const expiresAt = new Date(NOW.getTime() - 4 * DAY)
		const row = only(
			input({
				text: 'sarah@example.org',
				operationInvitations: [invitation('sarah@example.org', { expiresAt })],
			}),
		)
		expect(row).toMatchObject({
			detail: { kind: 'invitationExpired', date: expiresAt },
			action: 'resend',
			cancellable: false,
		})
	})

	it('failed send: « E-mail non envoyé », « Réessayer » runs the invitation again', () => {
		const statuses = new Map<string, RowStatus>([
			['email:alex@example.org', { state: 'failed', reason: 'sendFailed', retry: 'invite' }],
		])
		const row = only(input({ text: 'alex@example.org', statuses }))
		expect(row).toMatchObject({
			detail: { kind: 'failed', reason: 'sendFailed' },
			action: 'retry',
			retry: 'invite',
		})
	})

	it('incorrect address in a list; « Adresse à compléter » when alone', () => {
		const list = rows(input({ text: 'a@example.org, paul.drevet@' }))
		expect(list[1]).toMatchObject({ detail: { kind: 'invalid' }, action: null })
		expect(only(input({ text: 'paul.drevet@' })).detail).toEqual({ kind: 'incomplete' })
	})

	it('another Organization’s invitation, seen by an Éditeur: no action', () => {
		const row = only(
			input({
				text: 'lucas@example.org',
				operationInvitations: [invitation('lucas@example.org', { organizationId: OTHER_ORG })],
			}),
		)
		expect(row).toMatchObject({ detail: { kind: 'invitationSent' }, action: null })
		expect(row.cancellable).toBe(false)
	})

	it('the same invitation, seen by an Admin: « Renvoyer »', () => {
		const row = only(
			input({
				isAdmin: true,
				text: 'lucas@example.org',
				operationInvitations: [invitation('lucas@example.org', { organizationId: OTHER_ORG })],
			}),
		)
		expect(row.action).toBe('resend')
	})

	it.each([
		['trialLimit', null],
		['refused', null],
		['offline', 'retry'],
	] as const)('failure %s: action %s', (reason, action) => {
		const statuses = new Map<string, RowStatus>([
			['email:alex@example.org', { state: 'failed', reason, retry: 'invite' }],
		])
		const row = only(input({ text: 'alex@example.org', statuses }))
		expect(row).toMatchObject({ detail: { kind: 'failed', reason }, action })
	})

	it('oneself: « Vous », no action', () => {
		const row = only(input({ text: 'Claire@Example.org' }))
		expect(row).toMatchObject({ detail: { kind: 'self' }, action: null })
	})
})

describe('personRows: the field', () => {
	it('empty: the Organization members outside, then the pending invitations', () => {
		const sections = personRows(
			input({
				operationInvitations: [invitation('lucas@example.org')],
				organizationInvitationEmails: ['ines@example.org'],
			}),
		)
		expect(sections.map((section) => section.rows.map((row) => row.title))).toEqual([
			['Nora Sadi'],
			['ines@example.org', 'lucas@example.org'],
		])
	})

	it('empty with no reference Organization: nobody to add directly', () => {
		const sections = personRows(input({ myOrganizationId: null, organizationMembers: [] }))
		expect(sections[0]?.rows).toEqual([])
	})

	it('a name searches without accents nor capitals, in the Organization, the Operation and the invitations', () => {
		const found = rows(
			input({
				text: 'amblard',
				operationInvitations: [invitation('amblard.jr@example.org')],
				organizationMembers: [nora, { ...rose, userName: 'Rosé Amblard' }],
			}),
		)
		expect(found.map((row) => row.title)).toEqual(['amblard.jr@example.org', 'Rose Amblard'])
		expect(rows(input({ text: 'NÔRA' })).map((row) => row.title)).toEqual(['Nora Sadi'])
	})

	it('a name with no match gives no line', () => {
		expect(rows(input({ text: 'Zoé' }))).toEqual([])
	})

	it('a public link’s service account never appears', () => {
		const service = {
			userId: 'svc',
			userName: 'Lien public',
			userEmail: 'svc@x.org',
			isPublicLinkService: true,
		}
		const operationMembers = [operationMember(me), service]
		expect(rows(input({ text: 'lien', operationMembers }))).toEqual([])
	})
})

describe('personRows: one person, one line', () => {
	it('an Organization member also invited to the Operation has one line, « Ajouter »', () => {
		const data = input({ operationInvitations: [invitation('nora.sadi@example.org')] })
		const sections = personRows(data)
		expect(sections[0]?.rows.map((row) => row.action)).toEqual(['add'])
		expect(sections[1]?.rows).toEqual([])
		expect(only({ ...data, query: parseQuery('nora.sadi@example.org') }).action).toBe('add')
	})

	it('invited to both the Organization and the Operation: the Operation’s invitation wins', () => {
		const row = only(
			input({
				text: 'lucas@example.org',
				organizationInvitationEmails: ['lucas@example.org'],
				operationInvitations: [invitation('lucas@example.org')],
			}),
		)
		expect(row.detail.kind).toBe('invitationSent')
		expect(
			personRows(
				input({
					organizationInvitationEmails: ['lucas@example.org'],
					operationInvitations: [invitation('lucas@example.org')],
				}),
			)[1]?.rows,
		).toHaveLength(1)
	})

	it('two people with the same name: the address is added to both lines', () => {
		const homonym = { userId: 'rose2', userName: 'Rose Amblard', userEmail: 'rose2@example.org' }
		const found = rows(input({ text: 'rose', organizationMembers: [nora, homonym] }))
		// The Organization member's line already shows the address.
		expect(found.map((row) => row.disambiguation ?? row.detail.kind).sort()).toEqual([
			'email',
			'rose@example.org',
		])
	})
})

describe('personRows: during an action', () => {
	it('a line in progress is inactive and says so', () => {
		const statuses = new Map<string, RowStatus>([['user:nora', { state: 'pending', verb: 'add' }]])
		const row = only(input({ text: 'nora', statuses }))
		expect(row).toMatchObject({ pending: true, detail: { kind: 'pending', verb: 'add' } })
	})
})

describe('addAllCandidates and bulkActions', () => {
	it('« Tout ajouter » leaves the Agents out', () => {
		const agent = { userId: 'bot', userName: 'Bot', userEmail: 'bot@x.org', isAgent: true }
		const sections = personRows(
			input({
				organizationMembers: [nora, agent, { ...rose, userId: 'r3', userEmail: 'r3@x.org' }],
			}),
		)
		expect(addAllCandidates(sections).map((row) => row.userId)).toEqual(['nora', 'r3'])
	})

	it('a pasted list counts the people to add and to invite', () => {
		const sections = personRows(
			input({
				text: 'nora.sadi@example.org, alex@example.org, zoe@example.org, lucas@example.org, paul@',
				operationInvitations: [invitation('lucas@example.org')],
			}),
		)
		const { adds, invites } = bulkActions(sections)
		expect(adds).toHaveLength(1)
		expect(invites.map((row) => row.email)).toEqual(['alex@example.org', 'zoe@example.org'])
	})
})
