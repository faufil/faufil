import { sosAvailable } from './known-sos'
import type { SosView } from './sos-state'

// The server's answer, else the last one kept; no Moyen hides it, a sent SOS stays.
export function sosButtonShown(
	operation: { sosEnabled: boolean; status: string } | null | undefined,
	view: SosView,
	noAsset = false,
	knownOn = false,
): boolean {
	const standing = view.kind !== 'none' && view.kind !== 'refused'
	return (sosAvailable(operation, knownOn) && !noAsset) || standing
}
