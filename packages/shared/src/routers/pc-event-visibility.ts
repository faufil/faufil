import { getOperationRole } from '../authorization'
import { withoutProfileImages } from '../profile-image'
import { type RealtimeBusEvent, toClientEvent } from '../realtime-events'
import type { Context } from '../trpc-context'
import { canRespondToAlerts } from './alert-field'
import { withoutFileNames } from './message-attachment-rows'
import { isThreadVisibleToCaller } from './message-thread-access'

// `realtime.subscribe` (App PC): every event of the Operation, except a read,
// only told to those who may read its fil, and an Alerte, only told to those
// who may read the Alertes. The role and the list are read again on each event: a
// Responsable removed from the list, or an Admin who became Membre, stops receiving them
// while the subscription stays open.
export async function isPcEventVisible(
	session: NonNullable<Context['session']>,
	operationId: string,
	event: RealtimeBusEvent,
): Promise<boolean> {
	const userId = session.user.id
	if (event.operationId !== operationId) return false
	if (event.type === 'message.read') return isThreadVisibleToCaller(userId, operationId, event)
	if (event.type !== 'alert.changed') return true
	const role = await getOperationRole(session, operationId)
	return role !== null && canRespondToAlerts(operationId, userId, role)
}

// What the PC is handed of a visible event: a public link's service user sees no file
// names and no profile images.
export function toPcEvent(event: RealtimeBusEvent, hideNames: boolean) {
	return withoutProfileImages(withoutFileNames(toClientEvent(event), hideNames), hideNames)
}
