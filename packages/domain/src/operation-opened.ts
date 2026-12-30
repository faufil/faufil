// « Opération ouverte », on the phone of every person assigned to a Moyen when the
// Operation becomes ACTIVE. A push code of its own: the Journal entry stays
// `OPERATION_STATUS_CHANGED`, and the other status changes notify nobody.
export const OPERATION_OPENED_CODE = 'OPERATION_OPENED'

// The status an `OPERATION_STATUS_CHANGED` entry stores in `newStatusCode` on an opening.
export const OPERATION_OPENED_STATUS = 'ACTIVE'

export function isOperationOpening(entry: {
	code: string
	newStatusCode?: string | null
}): boolean {
	return entry.code === 'OPERATION_STATUS_CHANGED' && entry.newStatusCode === OPERATION_OPENED_STATUS
}

// What a pressed or displayed notification keeps: `code` and `operationId`, as in an APNs
// payload. Null for any other notification.
export function operationOpenedIn(data: Record<string, unknown> | undefined): string | null {
	if (data?.code !== OPERATION_OPENED_CODE) return null
	return typeof data.operationId === 'string' ? data.operationId : null
}
