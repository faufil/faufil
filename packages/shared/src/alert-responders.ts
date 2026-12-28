// Responsables d'alerte : qui désigne l'Opération pour être prévenu
// d'une Alerte, la prendre en charge et la lever, et qui est prévenu à défaut.
// Les lectures joignent toujours `operation_members` : un Responsable qui a quitté
// l'Opération, ou dont le rôle est devenu Observateur, ne compte plus.
import { and, db, eq, inArray, ne, operationAlertResponders, operationMembers } from '@faufil/db'

// Un Observateur n'agit pas : il ne peut ni être désigné ni agir en Responsable.
export function canBeAlertResponder(role: string | null | undefined): boolean {
	return role !== undefined && role !== null && role !== 'OBSERVER'
}

export async function listAlertResponderIds(operationId: string): Promise<string[]> {
	const rows = await db
		.select({ userId: operationAlertResponders.userId })
		.from(operationAlertResponders)
		.innerJoin(
			operationMembers,
			and(
				eq(operationMembers.operationId, operationAlertResponders.operationId),
				eq(operationMembers.userId, operationAlertResponders.userId),
			),
		)
		.where(
			and(
				eq(operationAlertResponders.operationId, operationId),
				ne(operationMembers.role, 'OBSERVER'),
			),
		)
	return rows.map((row) => row.userId)
}

export async function isAlertResponder(operationId: string, userId: string): Promise<boolean> {
	return (await listAlertResponderIds(operationId)).includes(userId)
}

async function adminAndEditorIds(operationId: string): Promise<string[]> {
	const rows = await db
		.select({ userId: operationMembers.userId })
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				inArray(operationMembers.role, ['ADMIN', 'EDITOR']),
			),
		)
	return rows.map((row) => row.userId)
}

// `ALERT_RAISED`, `ALERT_ACKNOWLEDGED` and `ALERT_CLOSED` go to the
// Responsables, or to every Admin and Éditeur when none is designated. The escalation
// widens the audience: every Admin and Éditeur, plus the Responsables.
export async function alertRecipients(operationId: string, escalated: boolean): Promise<string[]> {
	const responders = await listAlertResponderIds(operationId)
	if (!escalated && responders.length > 0) return responders
	return [...new Set([...(await adminAndEditorIds(operationId)), ...responders])]
}
