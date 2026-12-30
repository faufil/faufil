// A SOS received by SMS, confirmed by the Coordination or deposited
// by a teammate's phone: its position and time, and its Journal text.
import type { Alert, SmsRecord } from '@faufil/domain'

import { CAUSE_LABELS } from './alert-journal'
import { lastKnownPosition } from './alert-opening-position'
import { formatPosition } from './alert-position-text'

/** The record's own position and time, else the Moyen's last known one. */
export async function smsSosPosition(record: SmsRecord, assetId: string, userId: string | null) {
	if (!record.position) return lastKnownPosition(assetId, userId)
	return {
		lastLat: record.position.lat,
		lastLon: record.position.lon,
		lastCapturedAt: record.at,
		lastBatteryLevel: null,
	}
}

export interface SmsSosText {
	/** « de Léa (VPS 1) », or « du Moyen VPS 1 » when the person is unknown. */
	who: string
	/** « , confirmé par Paul » or « via Paul ». */
	by: string
	message: string | null
	path?: string // « par SMS » (the default), « par balise »
	/** The SOS was already open: it came « aussi » by SMS. */
	again: boolean
}

// « SOS de Léa (VPS 1) reçu par SMS via Paul : … Message : « … ». » `place` is the Alerte with the
// SMS's position: the one just opened, or the one found.
export function describeSmsSos(sos: SmsSosText, place: Alert): string {
	const message = sos.message ? ` Message : « ${sos.message} ».` : ''
	const path = sos.path ?? 'par SMS'
	const received = sos.again ? `reçu aussi ${path}` : `reçu ${path}`
	return `${CAUSE_LABELS.sos} ${sos.who} ${received}${sos.by} : ${formatPosition(place)}.${message}`
}
