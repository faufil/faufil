import { describe, expect, it } from 'vitest'

import {
	type SettingsAccessInput,
	alertRespondersEditable,
	settingsLock,
} from './parametres-access'

const admin: SettingsAccessInput = {
	status: 'ACTIVE',
	closedAt: null,
	canManageOps: true,
	isOperationAdmin: true,
	roleKnown: true,
}
const editor = { ...admin, isOperationAdmin: false }
const member = { ...editor, canManageOps: false }

describe('settingsLock', () => {
	it('leaves every section open to an Admin of an open Operation', () => {
		for (const section of ['general', 'zone', 'autorisations', 'securite', 'moyens'] as const) {
			expect(settingsLock(section, admin)).toBeNull()
		}
	})

	it('locks the sections `operation.update` saves for an Éditeur', () => {
		for (const section of ['general', 'zone', 'autorisations', 'securite'] as const) {
			expect(settingsLock(section, editor)).toEqual({ kind: 'role', needs: 'admin' })
		}
		for (const section of ['moyens', 'types-moyens', 'types-poi', 'types-zones'] as const) {
			expect(settingsLock(section, editor)).toBeNull()
		}
	})

	it('locks everything for a Membre, Acteur or Observateur', () => {
		expect(settingsLock('moyens', member)).toEqual({ kind: 'role', needs: 'editor' })
		expect(settingsLock('types-poi', member)).toEqual({ kind: 'role', needs: 'editor' })
		expect(settingsLock('zone', member)).toEqual({ kind: 'role', needs: 'admin' })
	})

	it('locks a closed Operation for everyone, with its closing date', () => {
		const closed = { status: 'CLOSED', closedAt: '2026-12-23T10:00:00.000Z' } as const
		for (const who of [admin, editor, member]) {
			expect(settingsLock('securite', { ...who, ...closed })).toEqual({
				kind: 'closed',
				closedAt: closed.closedAt,
			})
		}
	})

	it('leaves Participants open on a closed Operation, roles and invitations still working', () => {
		const closed = { ...admin, status: 'CLOSED' } as const
		expect(settingsLock('participants', closed)).toBeNull()
		expect(settingsLock('participants', { ...member, status: 'CLOSED' })).toEqual({
			kind: 'role',
			needs: 'editor',
		})
	})

	it('says nothing about the role while the members load', () => {
		expect(settingsLock('zone', { ...member, roleKnown: false })).toBeNull()
	})
})

// Review — `operation.setAlertResponders` accepts an Éditeur.
describe('alertRespondersEditable', () => {
	it('lets an Admin or an Éditeur pick the Responsables d’alerte of an open Operation', () => {
		expect(alertRespondersEditable(admin)).toBe(true)
		expect(alertRespondersEditable(editor)).toBe(true)
		expect(alertRespondersEditable(member)).toBe(false)
	})

	it('reads them on a closed Operation, whatever the role', () => {
		expect(alertRespondersEditable({ ...admin, status: 'CLOSED' })).toBe(false)
		expect(alertRespondersEditable({ ...editor, status: 'CLOSED' })).toBe(false)
	})
})
