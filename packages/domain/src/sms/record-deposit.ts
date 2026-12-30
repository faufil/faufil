// The records (« fiches ») a phone with internet deposits for teammates who had none. Each person signs their own records with a key per Operation; the
// server derives it from its secret on demand, so no key is stored anywhere.
import { z } from 'zod'

import { base64UrlDecode, base64UrlEncode, utf8Encode } from './bytes'
import { recordChannelSchema } from './record-origin'
import { hmacSha256 } from './sha256'
import { type SmsRecord, readSmsRecordAt } from './sms-record'

const KEY_LABEL = 'faufil/sms-record-key/v1'

/** HMAC of the Operation and the person under the server's secret: 32 bytes, never stored. */
export function deriveSmsRecordKey(
	serverSecret: string,
	operationId: string,
	userId: string,
): Uint8Array {
	return hmacSha256(utf8Encode(serverSecret), utf8Encode(`${KEY_LABEL}\0${operationId}\0${userId}`))
}

export const encodeSmsRecordKey = base64UrlEncode // As the mission context gives it

/** One record exactly, as `SmsRecord.bytes` in base64url; null when it is not one. */
export function decodeDepositedSmsRecord(encoded: string): SmsRecord | null {
	const bytes = base64UrlDecode(encoded)
	if (!bytes) return null
	const read = readSmsRecordAt(bytes, 0)
	return read && read.end === bytes.length ? read.record : null
}

export const SMS_DEPOSIT_MAX_RECORDS = 30

export const depositSmsRecordsInputSchema = z.object({
	operationId: z.string().uuid(),
	// A record is at most ~300 bytes (a message is 255 bytes at most): 400 base64url characters.
	records: z
		.array(
			z
				.string()
				.regex(/^[A-Za-z0-9_-]+$/)
				.max(400),
		)
		.min(1)
		.max(SMS_DEPOSIT_MAX_RECORDS),
	channel: recordChannelSchema.default({ kind: 'sms' }), // Phones not updated send none
})
export type DepositSmsRecordsInput = z.infer<typeof depositSmsRecordsInputSchema>

export const smsDepositRefusalSchema = z.enum([
	'corrupt', // not one record
	'unknownAuthor', // no member of the Operation has this short id, or two have it
	'unknownAsset',
	'unknownStatus', // a status no definition of the Operation has, or two have
	'badSignature',
	'readOnlyRole', // a status from an Observateur, who cannot change one
	'notAssigned', // the author was not on this Moyen at the time of the record
	'future',
	'paused', // a position or a message from a Moyen in Pause: only the SOS goes
	'operationClosed',
	'operationNotStarted', // still being prepared
	'repliesDisabled', // a message while the Operation turns off the field's replies
])
export type SmsDepositRefusal = z.infer<typeof smsDepositRefusalSchema>

/**
 * `accepted`: something new was recorded. `known`: this record, or this SOS attempt, was
 * already there. `older`: its position was older than the Moyen's, so it entered the history
 * and the Journal only. `refused`: nothing was recorded, for `reason`.
 */
export const smsDepositResultSchema = z.object({
	index: z.number().int(),
	status: z.enum(['accepted', 'known', 'older', 'refused']),
	reason: smsDepositRefusalSchema.nullable(),
	alertId: z.string().uuid().nullable(), // The Alerte its SOS opened or found, closed or not
	messageId: z.string().uuid().nullable(),
	reply: z.string().optional(), // A SOS from a beacon: the signed « reçu » to send back by radio
})
export type SmsDepositResult = z.infer<typeof smsDepositResultSchema>
