import type { TFunction } from 'i18next'
import { Linking } from 'react-native'

const ABUSE_ADDRESS = 'hello@faufil.org'
const ABUSE_SUBJECT = 'Signaler un usage abusif'

// Opens a draft the person reads before sending, carrying the Operation id and
// nothing else, the subject in French: the inbox sorts on it. Also from « Plus ».
export function openAbuseReport(t: TFunction, operationId: string): void {
	const subject = encodeURIComponent(ABUSE_SUBJECT)
	const body = encodeURIComponent(t('field.joinInvitation.reportAbuse.body', { operationId }))
	void Linking.openURL(`mailto:${ABUSE_ADDRESS}?subject=${subject}&body=${body}`)
}
