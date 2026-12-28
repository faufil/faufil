import { type ProposalHead, type ProposalInput, buildProposalView } from './distribution-selection'
import type { RoutingCard } from './routing-view'

// The head of each Tournée as it stands now, by Moyen.
export function currentHeads(cards: RoutingCard[]) {
	return new Map<string, ProposalHead>(
		cards.flatMap((card) => {
			const head = card.points.find((point) => point.stopId === null)
			return head ? [[card.assetId, head] as const] : []
		}),
	)
}

// The proposal as step 2 shows it, with the heads frozen when it was computed.
export function proposalView(
	result: { proposal: ProposalInput; heads: Map<string, ProposalHead> } | null,
	moyens: { id: string; name: string }[],
	pois: { id: string; name: string; lat: number | null; lon: number | null }[],
) {
	if (!result) return null
	return buildProposalView(result.proposal, {
		assetNames: new Map(moyens.map((moyen) => [moyen.id, moyen.name])),
		pois: new Map(pois.map((poi) => [poi.id, poi])),
		heads: result.heads,
	})
}
