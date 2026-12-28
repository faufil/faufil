// The `/sms` page of the App Coordination, for a link received without the
// App Terrain. Reading it records nothing; each record is confirmed on its own, through the same
// signed deposit as a relaying phone.
import { z } from 'zod'

import { operationStatusSchema } from '../operation'

const smsLinkTextSchema = z.string().min(1).max(2000)

export const readSmsLinkInputSchema = z.object({ link: smsLinkTextSchema })

export const confirmSmsRecordInputSchema = z.object({
	operationId: z.string().uuid(),
	link: smsLinkTextSchema,
	recordIndex: z.number().int().min(0),
})

/** Why the caller cannot confirm a record; null when they can. */
export const smsRecordBlockSchema = z.enum([
	'readOnly', // neither Admin nor an Éditeur who may edit this Moyen
	'badSignature', // the author is unknown or the record was changed
	'unknownAsset', // no Moyen of the Operation matches: deleted, or never there
	'operationClosed',
	'operationNotStarted',
])
export type SmsRecordBlock = z.infer<typeof smsRecordBlockSchema>

export const smsPageRecordSchema = z.object({
	/** The record's place in the link, which `confirmRecord` takes back. */
	index: z.number().int(),
	kind: z.enum(['sos', 'position', 'message']),
	asset: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
	authorName: z.string().nullable(),
	at: z.date(),
	position: z
		.object({ lat: z.number(), lon: z.number(), accuracyMeters: z.number().nullable() })
		.nullable(),
	message: z.string().nullable(),
	/** The Moyen's position on the map, when it is newer than the record's. */
	newerOnMap: z.date().nullable(),
	/** The Alerte this SOS attempt already opened, closed or not. */
	alertId: z.string().uuid().nullable(),
	/** This very record is already on the server: when, and through whose phone or page. */
	received: z.object({ at: z.date(), viaName: z.string().nullable() }).nullable(),
	blockedBy: smsRecordBlockSchema.nullable(),
})
export type SmsPageRecord = z.infer<typeof smsPageRecordSchema>

export const smsPageSchema = z.discriminatedUnion('ok', [
	z.object({
		ok: z.literal(true),
		operation: z.object({ id: z.string().uuid(), name: z.string(), status: operationStatusSchema }),
		records: z.array(smsPageRecordSchema),
	}),
	// `noAccess`: no Operation of the caller has this link, so nothing more is said.
	z.object({ ok: z.literal(false), reason: z.enum(['corrupt', 'unknownVersion', 'noAccess']) }),
])
export type SmsPage = z.infer<typeof smsPageSchema>

/** What came by SMS in an Operation, for « reçue par SMS à 15:14, via Alix Roche ». */
export const smsReceiptSchema = z.object({
	assetId: z.string().uuid(),
	capturedAt: z.date(),
	receivedAt: z.date(),
	viaName: z.string().nullable(),
	positionOutcome: z.enum(['current', 'history']).nullable(),
	alertId: z.string().uuid().nullable(),
	messageId: z.string().uuid().nullable(),
})
export type SmsReceipt = z.infer<typeof smsReceiptSchema>

export function smsRecordKind(record: {
	sosAttemptShortId: Uint8Array | null
	position: unknown
}): SmsPageRecord['kind'] {
	if (record.sosAttemptShortId) return 'sos'
	return record.position ? 'position' : 'message'
}

/** SOS first, then positions, then messages; the link's order within each. */
export function sortSmsPageRecords<T extends Pick<SmsPageRecord, 'kind' | 'index'>>(
	records: readonly T[],
): T[] {
	const rank = { sos: 0, position: 1, message: 2 }
	return [...records].sort((a, b) => rank[a.kind] - rank[b.kind] || a.index - b.index)
}
