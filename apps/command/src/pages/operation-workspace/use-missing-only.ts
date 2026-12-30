import { useOptionalOperationWorkspace } from './workspace-context'

// The Pilotage filter's share of « Voir les autres » (opened-Operation banner): only the
// Moyens it names stay. Off in edit mode, like the other filters, and gone with « Tout afficher ».
export function useMissingOnly(suspended: boolean) {
	const missing = useOptionalOperationWorkspace()?.missingPositionFilter
	const ids = suspended ? null : (missing?.ids ?? null)
	return {
		active: ids !== null,
		count: ids ? 1 : 0,
		narrow(assets: readonly { id: string }[], excluded: Set<string>): void {
			for (const asset of assets) if (ids && !ids.has(asset.id)) excluded.add(asset.id)
		},
		withClear: (clear: () => void) => () => {
			clear()
			missing?.clear()
		},
	}
}
