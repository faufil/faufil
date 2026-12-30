import { type RecordChannel, type SmsRecord, base64UrlEncode } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { loadStoredLanguage } from '../language'
import { displayFamilyNotification } from '../notifications'
import { type RosterIdentity, resolveRecordAuthor } from './received-record-view'

// A teammate's SOS heard by this phone rings as an Alerte does. It never says that the
// Coordination knows: only the server's answer to the deposit can say that.

// The roster the app last read, so the ring can name the person without React.
let knownRoster: readonly RosterIdentity[] = []

export function rememberRosterForReceivedRecords(roster: readonly RosterIdentity[]): void {
	knownRoster = roster
}

export async function ringForReceivedSos(
	operationId: string,
	record: SmsRecord,
	channel: RecordChannel,
): Promise<void> {
	const { t } = createI18nInstance(await loadStoredLanguage())
	const author = resolveRecordAuthor({ record }, knownRoster)
	const name = author.userName ?? t('field.receivedRecords.unknownTeammate')
	const attempt = record.sosAttemptShortId ? base64UrlEncode(record.sosAttemptShortId) : ''
	await displayFamilyNotification({
		id: `received-sos:${attempt}`, // The same attempt heard again replaces it
		family: 'sos',
		title: t('field.receivedRecords.sosTitle', { name }),
		body: t(`field.receivedRecords.sosBody.${channel.kind}`),
		data: { target: 'Map', operationId },
	}).catch(() => console.warn('[received-records] could not ring for a received SOS'))
}
