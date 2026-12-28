import { useState } from 'react'

// Which Moyen cards of the Équipes panel are expanded, plus the "tout déplier" toggle.
export function useExpandedAssets(assets: readonly { id: string }[]) {
	const [expandedAssetIds, setExpandedAssetIds] = useState<Set<string>>(new Set())
	const allExpanded = expandedAssetIds.size >= assets.length

	function toggle(assetId: string) {
		setExpandedAssetIds((current) => {
			const next = new Set(current)
			if (next.has(assetId)) next.delete(assetId)
			else next.add(assetId)
			return next
		})
	}

	// The Moyen that just received a User expands, leaving the others as they are.
	function expand(assetId: string) {
		setExpandedAssetIds((current) => {
			if (current.has(assetId)) return current
			const next = new Set(current)
			next.add(assetId)
			return next
		})
	}

	function toggleAll() {
		setExpandedAssetIds(new Set(allExpanded ? [] : assets.map((asset) => asset.id)))
	}

	return {
		isExpanded: (assetId: string) => expandedAssetIds.has(assetId),
		allExpanded,
		toggle,
		expand,
		toggleAll,
	}
}
