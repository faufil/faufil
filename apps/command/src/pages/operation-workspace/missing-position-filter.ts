import { useMemo, useState } from 'react'

// « Voir les autres » on the opened-Operation banner: Pilotage shows only the Moyens
// that send no position yet. Lives in the workspace (the banner is outside the panel) and
// is cleared like any other filter, by « Tout afficher ».
export function useMissingPositionFilter() {
	const [ids, setIds] = useState<ReadonlySet<string> | null>(null)
	return useMemo(
		() => ({
			ids,
			show: (assetIds: readonly string[]) => setIds(new Set(assetIds)),
			clear: () => setIds(null),
		}),
		[ids],
	)
}

export type MissingPositionFilter = ReturnType<typeof useMissingPositionFilter>
