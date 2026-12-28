// The crew member puts their Moyen on Pause (`unavailable`), for the SMS tests that backdate it.
import { and, db, eq, logEntries } from '@faufil/db'

import { type createCaller, waitFor } from './router-harness'

type Caller = ReturnType<typeof createCaller>

export async function pauseMoyen(admin: Caller, crew: Caller, operationId: string) {
	const statuses = await admin.assetStatus.list({ operationId })
	const unavailable = statuses.find((status) => status.code === 'unavailable')
	if (!unavailable) throw new Error('unavailable status not seeded')
	const asset = await crew.asset.setMyStatus({ operationId, statusId: unavailable.id })
	// `setMyStatus` writes its Journal entry without awaiting it. A test that backdates
	// the Pause must find that entry first, or the insert lands after and keeps the time of now.
	await waitFor(async () => {
		const [entry] = await db
			.select({ id: logEntries.id })
			.from(logEntries)
			.where(
				and(
					eq(logEntries.targetId, asset.id),
					eq(logEntries.code, 'ASSET_STATUS_CHANGED'),
					eq(logEntries.newStatusCode, 'unavailable'),
				),
			)
		return entry
	})
	return statuses
}
