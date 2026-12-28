import { StorageLimitError, withStorageReservation } from '@faufil/shared'
import type { Context } from 'hono'

type Reservation = Parameters<typeof withStorageReservation>

// A route that stores a file: `write` records it only if the trial has room,
// in one locked step (`withStorageReservation`). Refused: `discard` drops what was already
// written to disk, and the answer is a 413 with the route's stable `code`, the room left and
// the size asked for.
export async function reserveStorageOr413<T>(
	c: Context,
	input: {
		operationId: string
		bytes: number
		code: string
		discard: () => Promise<void>
	},
	write: (tx: Parameters<Reservation[2]>[0]) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
	try {
		return { ok: true, value: await withStorageReservation(input.operationId, input.bytes, write) }
	} catch (error) {
		if (!(error instanceof StorageLimitError)) throw error
		await input.discard()
		const { remainingBytes, requestedBytes } = error
		return {
			ok: false,
			response: c.json({ error: input.code, remainingBytes, requestedBytes }, 413),
		}
	}
}
