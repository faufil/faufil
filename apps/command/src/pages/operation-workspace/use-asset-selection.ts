import { useState } from 'react'

// The Moyens selected on an Operation page, shared by the panel and the map. Used by both
// workspaces (signed-in and public link): an Observateur selects to locate, too.
export function useAssetSelection() {
	const [selectedAssetIds, setSelectedAssetIds] = useState<Set<string>>(new Set())

	function toggleAssetSelection(assetId: string) {
		setSelectedAssetIds((current) => {
			const next = new Set(current)
			if (next.has(assetId)) next.delete(assetId)
			else next.add(assetId)
			return next
		})
	}
	// Maj + clic, Maj + glisser and Ctrl + A only ever add.
	function addAssetsToSelection(assetIds: readonly string[]) {
		setSelectedAssetIds((current) => {
			if (assetIds.every((id) => current.has(id))) return current
			return new Set([...current, ...assetIds])
		})
	}

	return {
		selectedAssetIds,
		toggleAssetSelection,
		addAssetsToSelection,
		clearAssetSelection: () => setSelectedAssetIds(new Set()),
		selectOnly: (assetId: string) => setSelectedAssetIds(new Set([assetId])),
	}
}
