// One row as the native side wrote it, turned into what `phoneMeasure.ingest`
// takes. The server validates each row on its own; this only translates the network and the
// time.
import { toPhoneNetwork } from './network'

/** Null for a row the phone cannot read: the server would refuse it anyway. */
export function toIngestRow(text: string): Record<string, unknown> | null {
	let raw: unknown
	try {
		raw = JSON.parse(text)
	} catch {
		return null
	}
	if (typeof raw !== 'object' || raw === null) return null
	const { transport, networkType, capturedAt, ...rest } = raw as Record<string, unknown>
	if (typeof rest.seq !== 'number' || typeof capturedAt !== 'number') return null
	return {
		...rest,
		capturedAt: new Date(capturedAt).toISOString(),
		network: toPhoneNetwork(transport, networkType),
	}
}
