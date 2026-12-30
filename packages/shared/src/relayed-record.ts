// A deposited record once its author, Moyen and status are known, and how the Journal
// names the path it took to the depositing phone.
import type { RecordChannel, SmsRecord } from '@faufil/domain'

import type { StatusDefinition } from './asset-sheet/status'

export interface RelayedRecord {
	operationId: string
	record: SmsRecord
	/** Hex SHA-256 of the record's bytes. */
	hash: string
	author: { id: string; name: string; organizationId: string }
	asset: { id: string; name: string; organizationId: string; teamId: string | null }
	status: StatusDefinition | null
	via: { id: string; name: string }
	channel: RecordChannel
}

// « par SMS », « par balise » or « par balise, 2 relais ».
export function pathText({ channel }: RelayedRecord): string {
	if (channel.kind === 'sms') return 'par SMS'
	if (channel.hops === 0) return 'par balise'
	return `par balise, ${channel.hops} relais`
}

export const receivedText = (relayed: RelayedRecord) =>
	`reçu ${pathText(relayed)} via ${relayed.via.name}`
