// Sends the rows the native side kept, when JavaScript runs: back to the
// foreground, a position received, a heartbeat, the headless task. At most once a minute.
// A row leaves the phone only once the server answered: the batch is confirmed up to its
// highest number after a successful send, never before. Rows the server discards (outside an
// Affectation, during a Pause) go as well. A failed send keeps everything; the server's
// unique (launch, number) index drops what it already has when they come again.
import { PHONE_MEASURE_BATCH_MAX } from '@faufil/domain'

import type { NativePhoneMeasuresApi } from './native'
import { toIngestRow } from './rows'
import { notePhoneMeasuresSent } from './status'

export const FLUSH_INTERVAL_MS = 60_000
// A phone back after days offline catches up in a few minutes, below the server's limit.
const MAX_BATCHES_PER_FLUSH = 5

export type SendPhoneMeasures = (input: {
	sentAt: Date
	rows: Record<string, unknown>[]
}) => Promise<unknown>

export interface FlushDeps {
	native: Pick<NativePhoneMeasuresApi, 'read' | 'confirm'>
	send: SendPhoneMeasures
	now?: () => number
}

let lastFlushAt: number | null = null
let flushing: Promise<number> | null = null

/** Resolves with the number of rows confirmed; 0 when skipped, empty, or failed. */
export function flushPhoneMeasures(deps: FlushDeps): Promise<number> {
	const now = (deps.now ?? Date.now)()
	if (flushing) return flushing
	if (lastFlushAt !== null && now - lastFlushAt < FLUSH_INTERVAL_MS) return Promise.resolve(0)
	lastFlushAt = now
	flushing = sendBatches(deps).finally(() => {
		flushing = null
	})
	return flushing
}

async function sendBatches({ native, send }: FlushDeps): Promise<number> {
	let confirmed = 0
	for (let batch = 0; batch < MAX_BATCHES_PER_FLUSH; batch++) {
		const stored = await native.read(PHONE_MEASURE_BATCH_MAX)
		if (stored.length === 0) break
		// A row the phone cannot read goes with its batch: sending it again would not help.
		const rows = stored.map((row) => toIngestRow(row.json)).filter((row) => row !== null)
		if (rows.length > 0) {
			try {
				await send({ sentAt: new Date(), rows })
			} catch (error) {
				console.warn('[phone-measures] send failed, kept for the next attempt', error)
				break
			}
			await notePhoneMeasuresSent(rows, new Date()) // The Diagnostic screen
		}
		await native.confirm(Math.max(...stored.map((row) => row.seq)))
		confirmed += rows.length
		if (stored.length < PHONE_MEASURE_BATCH_MAX) break
	}
	return confirmed
}

/** Tests only. */
export function resetPhoneMeasuresFlushForTests(): void {
	lastFlushAt = null
	flushing = null
}
