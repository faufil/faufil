import { NOTIFIED_CODES } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { describe, expect, it } from 'vitest'

import { buildApnsBody } from './apns-transport'
import type { NotificationPayload } from './transport'

// iOS looks each loc-key up in the App Terrain's Localizable.strings, which
// apps/field/scripts/ios-push-strings.js writes from `field.notifications.push`. A key sent
// here with no string there shows raw on the phone.
const payload = (code: string, level = 'info'): NotificationPayload => ({
	code,
	operationId: 'op',
	logEntryId: 'entry',
	level,
	target: 'Me',
	renderMode: 'alert',
	family: 'information',
})

describe('APNs loc-keys', () => {
	const codes = [...NOTIFIED_CODES, 'UNKNOWN_CODE']

	it.each(['fr', 'en'])('every key sent exists in %s', (language) => {
		const i18n = createI18nInstance(language)
		// An urgent Message (level 3) has keys of its own. So do the end of an SOS
		// and the passage to the next point.
		const payloads = [
			...codes.map((code) => payload(code)),
			payload('MESSAGE_SENT', '3'),
			{ ...payload('ALERT_ACKNOWLEDGED'), alertCause: 'sos' as const },
			{ ...payload('ALERT_CLOSED'), alertCause: 'sos' as const },
			{ ...payload('POI_ASSIGNMENT_CREATED'), autoAdvance: true },
		]
		for (const sent of payloads) {
			const { code } = sent
			const alert = (buildApnsBody(sent).aps as { alert: Record<string, string> }).alert
			for (const key of [alert['title-loc-key'], alert['loc-key']]) {
				expect(i18n.exists(`field.notifications.${key}`), `${code} → ${key}`).toBe(true)
			}
		}
	})
})
