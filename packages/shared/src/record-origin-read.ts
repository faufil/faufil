// The Origine of a row as the apps read it. A message, an Alerte, a Moyen's position and a
// Journal entry carry `relayed_record_id`: null when it came over internet, else the record
// (« fiche ») deposited for it, which holds the path, the relays and whose phone deposited it.
import { db, eq, inArray, smsRelayedRecords, users } from '@faufil/db'
import { type DataOrigin, INTERNET_ORIGIN } from '@faufil/domain'

export async function loadOrigins(
	relayedRecordIds: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, DataOrigin>> {
	const ids = [...new Set(relayedRecordIds.filter((id): id is string => !!id))]
	if (ids.length === 0) return new Map()
	const rows = await db
		.select({
			id: smsRelayedRecords.id,
			channel: smsRelayedRecords.channel,
			connectorType: smsRelayedRecords.connectorType,
			hops: smsRelayedRecords.hops,
			viaUserId: smsRelayedRecords.viaUserId,
			viaName: users.name,
		})
		.from(smsRelayedRecords)
		.leftJoin(users, eq(users.id, smsRelayedRecords.viaUserId))
		.where(inArray(smsRelayedRecords.id, ids))
	return new Map(
		rows.map(({ id, viaName, ...origin }) => [id, { ...origin, viaName: viaName ?? null }]),
	)
}

/** A record removed since (its Operation's retention) reads as internet. */
export function originIn(origins: Map<string, DataOrigin>, id: string | null | undefined) {
	return (id && origins.get(id)) || INTERNET_ORIGIN
}

/** Each row with its `origin`, in one query for the whole list. */
export async function withOrigins<T extends { relayedRecordId?: string | null }>(
	rows: T[],
): Promise<Array<T & { origin: DataOrigin }>> {
	const origins = await loadOrigins(rows.map((row) => row.relayedRecordId))
	return rows.map((row) => ({ ...row, origin: originIn(origins, row.relayedRecordId) }))
}

export async function originOfRecord(relayedRecordId: string | null): Promise<DataOrigin> {
	return originIn(await loadOrigins([relayedRecordId]), relayedRecordId)
}
