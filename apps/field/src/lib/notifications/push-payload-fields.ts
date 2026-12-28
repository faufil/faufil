// What a newer server adds to the push payload, and the text it changes. `displayKey`
// is the notification the event is shown under (one per Alerte, one trip per Moyen); `alertId`,
// `alertCause` and `dispatchId` let the phone settle an Alerte or order a trip; `autoAdvance`
// marks the passage to the next point of a Tournée. Opaque ids and categories.
import { alertCauseSchema } from '@faufil/domain'

import { alertCauseLabelKey } from '../alert-cause-label'
import type { PushPayload } from './push-payload'

type Translate = (key: string, options?: Record<string, unknown>) => string

const OPTIONAL_STRINGS = ['collapseKey', 'displayKey', 'alertId', 'dispatchId'] as const

// Each one kept only when well-formed: a bad field must never drop the whole push.
export function optionalFields(record: Record<string, unknown>): Partial<PushPayload> {
	const fields: Partial<PushPayload> = {}
	for (const name of OPTIONAL_STRINGS) {
		const value = record[name]
		if (typeof value === 'string') fields[name] = value
	}
	const cause = alertCauseSchema.safeParse(record.alertCause)
	if (cause.success) fields.alertCause = cause.data
	if (record.autoAdvance === true) fields.autoAdvance = true
	return fields
}

// The end of an Alerte other than an SOS names its cause (« Check-in manqué »): the title of an
// SOS already does.
export function bodyOf(payload: PushPayload, stem: string, t: Translate): string {
	const namesCause = stem === 'alertAcknowledged' || stem === 'alertClosed'
	if (namesCause && payload.alertCause) return t(alertCauseLabelKey(payload.alertCause))
	return t(`field.notifications.push.${stem}.body`)
}
