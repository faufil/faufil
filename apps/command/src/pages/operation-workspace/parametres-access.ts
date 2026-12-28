import type { OperationStatus } from '@faufil/domain'

import type { ParametresSection } from './parametres-sections'
import { useOperationWorkspace } from './workspace-context'

// Who may change each settings section, so the screen follows the server instead of
// showing greyed fields. `operation.update` runs `requireOperationAdmin`: the sections it
// saves are an Operation Admin's, and an Éditeur reads them like a Membre does.
const ADMIN_SECTIONS: ReadonlySet<ParametresSection> = new Set([
	'general',
	'zone',
	'autorisations',
	'securite',
])

export type SettingsLock =
	| { kind: 'closed'; closedAt: string | null }
	| { kind: 'role'; needs: 'admin' | 'editor' }
	| null

export interface SettingsAccessInput {
	status: OperationStatus
	closedAt: string | null
	canManageOps: boolean
	isOperationAdmin: boolean
	// The role is not known until the members have loaded: no role notice before then.
	roleKnown: boolean
}

// The role a section needs. Participants stays open on a closed Operation: changing a role and
// adding or removing someone still work there.
function sectionNeeds(section: ParametresSection) {
	return ADMIN_SECTIONS.has(section) ? 'admin' : 'editor'
}

// Why the section is read-only, or null when it can be changed. A closed Operation comes
// first: reopening it is the way back, whatever the role.
export function settingsLock(section: ParametresSection, input: SettingsAccessInput): SettingsLock {
	if (input.status === 'CLOSED' && section !== 'participants')
		return { kind: 'closed', closedAt: input.closedAt }
	const needs = sectionNeeds(section)
	const allowed = needs === 'admin' ? input.isOperationAdmin : input.canManageOps
	return input.roleKnown && !allowed ? { kind: 'role', needs } : null
}

// `ws.readOnly` is the dissolved owner: nothing global can change then.
export function useSettingsAccess(section: ParametresSection) {
	const ws = useOperationWorkspace()
	const input: SettingsAccessInput = {
		status: ws.operation?.status ?? 'ACTIVE',
		closedAt: ws.operation?.closedAt ?? null,
		canManageOps: ws.canManageOps,
		isOperationAdmin: ws.isOperationAdmin,
		roleKnown: ws.members !== undefined,
	}
	const lock = ws.operation ? settingsLock(section, input) : null
	// Before the members load, the role is unknown: nothing is editable yet, and nothing is said.
	const editable = settingsLock(section, { ...input, roleKnown: true }) === null
	return { lock, canEdit: !ws.readOnly && editable }
}

// Review — the Responsables d'alerte save through `operation.setAlertResponders`, which an
// Éditeur may call: on an open Operation they stay editable for them, while the rest of
// SOS et solo (saved by `operation.update`) is an Admin's.
export function alertRespondersEditable(
	input: Pick<SettingsAccessInput, 'status' | 'canManageOps'>,
) {
	return input.status !== 'CLOSED' && input.canManageOps
}

export function useAlertRespondersAccess() {
	const ws = useOperationWorkspace()
	const status = ws.operation?.status
	const editable = !!status && alertRespondersEditable({ status, canManageOps: ws.canManageOps })
	return { canEdit: !ws.readOnly && editable }
}

// Who may edit a Type catalog, and reorder it: an Éditeur or Admin, on an open Operation. The
// three Types sections follow the same rule.
export function useTypesAccess() {
	const ws = useOperationWorkspace()
	return { canEdit: useSettingsAccess('types-moyens').canEdit, operationId: ws.operationId }
}
