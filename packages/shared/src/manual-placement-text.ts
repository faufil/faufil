// The Journal text of a manual position: its source, its reading time, and whether
// it only entered the history. Hardcoded French, like every server-written description.
import type { ManualPositionSource } from '@faufil/domain'

import { formatJournalTime } from './journal-time'

const SOURCE_TEXT: Record<ManualPositionSource, string> = {
	map: 'placée à la main',
	radio: 'reçue par radio',
	sms: 'reçue par SMS',
	other: 'saisie à la main',
}

export interface ManualPlacement {
	source: ManualPositionSource
	capturedAt: Date
	/** False when the point was older than the Moyen's and moved nothing. */
	current: boolean
	received?: string // « reçue par balise », for a deposited record
}

export function describeManualPlacement(assetName: string, placement: ManualPlacement): string {
	if (placement.source === 'map' && placement.current) {
		return `${assetName} placé à la main sur la carte.`
	}
	const time = formatJournalTime(placement.capturedAt)
	const history = placement.current
		? ''
		: ", plus ancienne que sa position actuelle : ajoutée à l'historique seulement"
	return `${assetName} : position ${placement.received ?? SOURCE_TEXT[placement.source]}, relevée à ${time}${history}.`
}
