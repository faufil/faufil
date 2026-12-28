import { countAvailableAssets } from './moyen-secondary-line'

// The header of one Team (`null`: the Moyens without one), from the whole roster:
// a filter hides rows, it does not change how many Moyens the Team has.
export function teamAvailability(
	roster: { teamId: string | null; statusId: string | null }[],
	teamId: string | null,
	statuses: Parameters<typeof countAvailableAssets>[1],
) {
	const assets = roster.filter((asset) => (asset.teamId ?? null) === teamId)
	return { available: countAvailableAssets(assets, statuses), total: assets.length }
}
