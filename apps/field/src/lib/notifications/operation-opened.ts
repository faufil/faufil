// « Opération ouverte »: the push that tells a phone in a pocket to open the app. Shown
// only while it is still true, and gone once the person is in that Operation.
import { OPERATION_OPENED_CODE } from '@faufil/domain'

export interface OperationOpenedDeps {
	// The Operation on screen while the app is in the foreground, else null.
	onScreen?: () => string | null
	// Its status now (`operation.get`).
	status?: (operationId: string) => Promise<string>
}

// Past this, the notification goes out without the answer: the ring never waits on the network.
export const STATUS_WAIT_MS = 3000

async function statusWithin(
	operationId: string,
	status: NonNullable<OperationOpenedDeps['status']>,
): Promise<string | null> {
	let timer: ReturnType<typeof setTimeout> | undefined
	const waited = new Promise<null>((resolve) => {
		timer = setTimeout(() => resolve(null), STATUS_WAIT_MS)
	})
	const answer = status(operationId).catch(() => null)
	const first = await Promise.race([answer, waited])
	clearTimeout(timer)
	return first
}

// Nothing when the app already shows this Operation, or when it is no longer open. Without an
// answer (no network, signed out), it shows: the person may be the only one not tracking.
export async function operationOpenedShows(
	payload: { code: string; operationId: string },
	deps: OperationOpenedDeps | undefined,
): Promise<boolean> {
	if (payload.code !== OPERATION_OPENED_CODE) return true
	if (deps?.onScreen?.() === payload.operationId) return false
	if (!deps?.status) return true
	const status = await statusWithin(payload.operationId, deps.status)
	return status === null || status === 'ACTIVE'
}
