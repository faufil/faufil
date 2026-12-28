// Each person's key for signing her records in an Operation. Derived from
// the server's session secret under a label of its own, so there is nothing to store, rotate
// or leak in a backup. Changing `BETTER_AUTH_SECRET` signs everyone out and changes every key;
// the App Terrain gets the new one in its next mission context. The key goes to its owner only
// and enters no log.
import { deriveSmsRecordKey, encodeSmsRecordKey, serverConfig } from '@faufil/domain'

// Development and tests run without `BETTER_AUTH_SECRET` (it is required in production only).
const DEVELOPMENT_SECRET = 'navis-development-sms-record-key'

export function smsRecordKey(operationId: string, userId: string): Uint8Array {
	const secret = serverConfig().authSecret ?? DEVELOPMENT_SECRET
	return deriveSmsRecordKey(secret, operationId, userId)
}

export function encodedSmsRecordKey(operationId: string, userId: string): string {
	return encodeSmsRecordKey(smsRecordKey(operationId, userId))
}
