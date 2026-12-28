import { getTrpcErrorCode } from '@/lib/query-error-handling'

// A grouped action runs Moyen by Moyen, in parallel, with each
// Moyen's own rights: one failure never stops the others, and the report says why a
// Moyen was skipped.
// `notWritable`: « Message à chacun » skips the threads the caller cannot write to.
export type BulkSkipReason = 'noDestination' | 'notWritable' | 'forbidden' | 'error'
export type BulkAction = 'status' | 'recall' | 'team' | 'message'
export interface BulkReport {
	changed: string[]
	skipped: { assetId: string; reason: BulkSkipReason }[]
}

// One Moyen's call; false when the action does not apply to that Moyen (nothing to call),
// reported under `notApplicable`.
export type BulkRun = (assetId: string) => Promise<unknown> | false

export async function runBulk(
	assetIds: string[],
	run: BulkRun,
	notApplicable: BulkSkipReason = 'noDestination',
): Promise<BulkReport> {
	const outcomes = await Promise.all(
		assetIds.map(async (assetId): Promise<BulkSkipReason | null> => {
			const call = run(assetId)
			if (call === false) return notApplicable
			try {
				await call
				return null
			} catch (error) {
				return getTrpcErrorCode(error) === 'FORBIDDEN' ? 'forbidden' : 'error'
			}
		}),
	)
	const report: BulkReport = { changed: [], skipped: [] }
	outcomes.forEach((reason, index) => {
		const assetId = assetIds[index] as string
		if (reason) report.skipped.push({ assetId, reason })
		else report.changed.push(assetId)
	})
	return report
}
