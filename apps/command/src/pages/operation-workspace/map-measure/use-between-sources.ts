import { useMemo } from 'react'

import type { BetweenSources } from './between-sources'

// The same object while none of the five changes: the Moyens are counted again only then.
export function useBetweenSources(options: BetweenSources): BetweenSources {
	const { positions, assets, statuses, assetTypes, filteredOutAssetIds } = options
	return useMemo(
		() => ({ positions, assets, statuses, assetTypes, filteredOutAssetIds }),
		[positions, assets, statuses, assetTypes, filteredOutAssetIds],
	)
}
