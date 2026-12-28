import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useTRPC } from '@/lib/trpc'

import { type ProposalHead, type ProposalInput, poiChoices } from './distribution-selection'
import { withManualOrders } from './manual-order'
import { useLocatedMoyens } from './moyen-position'
import { type MoyenInput, moyenRows } from './moyen-rows'
import { currentHeads, proposalView } from './proposal-context'
import { shownSelection, useDistributionFilters } from './use-distribution-filters'
import { useManualOrders } from './use-manual-orders'
import { useRoutingView } from './use-routing-view'

type ProposeInput = { operationId: string; assetIds: string[]; poiIds: string[] }

export interface DistributionFlowInput {
	operationId: string
	moyens: MoyenInput[]
	// « Ajouter des POI à cette Tournée »: only this Moyen is ticked.
	assetId?: string
	onClose: () => void
}

// The state of « Nouveau routage », whatever draws it: the desktop window
// (`distribution-dialog.tsx`) or the phone's steps. Nothing reaches the server before
// `confirm`: `propose` and the hand-made orders only compute.
export function useDistributionFlow({
	operationId,
	moyens,
	assetId,
	onClose,
}: DistributionFlowInput) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const tours = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const pois = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { positions, located } = useLocatedMoyens(operationId)
	const routing = useRoutingView(operationId, moyens)

	const rows = moyenRows(moyens, tours.data ?? [], located)
	const choices = poiChoices(pois.data ?? [], tours.data ?? [])

	const picks = useDistributionPicks(rows, choices, assetId)
	const { setPickedMoyens, setPickedPois, selectedMoyens, selectedPois } = picks
	const filters = useDistributionFilters()
	const shownSel = shownSelection(rows, choices, filters, selectedMoyens, selectedPois)

	const propose = useMutation(trpc.distribution.propose.mutationOptions())
	// Kept here so the review stays up while it is computed again.
	const [result, setResult] = useState<{
		proposal: ProposalInput & { stateToken: string }
		input: ProposeInput
		heads: Map<string, ProposalHead>
		// Each Tournée's order when it was computed: what « Déplacé » compares with.
		previous: Map<string, string[]>
	} | null>(null)
	const ordering = useManualOrders(operationId)
	// The proposal as shown and applied: with the orders changed by hand.
	const shown = result && {
		...result,
		proposal: withManualOrders(result.proposal, ordering.orders, result.previous),
	}
	const apply = useMutation(
		trpc.distribution.applyProposal.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.tour.list.queryKey({ operationId }) })
				queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.listActive.queryKey({ operationId }),
				})
				onClose()
			},
		}),
	)
	// Something the proposal relies on changed or disappeared.
	const stale = ['CONFLICT', 'NOT_FOUND'].includes(apply.error?.data?.code ?? '')
	const loading = tours.isLoading || pois.isLoading
	const loadFailed = tours.isError || pois.isError

	const heads = currentHeads(routing.cards)
	const view = proposalView(shown, moyens, pois.data ?? [])

	const compute = (input: ProposeInput) => {
		// The default selection follows live data: freeze what was asked for.
		// Hidden ticks stay: removing a filter brings them back as they were left.
		setPickedMoyens(new Set([...selectedMoyens, ...input.assetIds]))
		setPickedPois(new Set([...selectedPois, ...input.poiIds]))
		apply.reset()
		const previous = new Map(
			(tours.data ?? []).map((tour) => [tour.assetId, tour.stops.map((stop) => stop.poiId)]),
		)
		propose.mutate(input, {
			// The heads of that moment: a Dépêche sent later doesn't rewrite the proposal.
			onSuccess: (proposal) => {
				ordering.clear()
				setResult({ proposal, input, heads, previous })
			},
		})
	}
	const back = () => {
		apply.reset()
		propose.reset()
		ordering.clear()
		setResult(null)
	}
	const confirm = () => {
		if (!shown) return
		apply.mutate({
			...shown.input,
			stateToken: shown.proposal.stateToken,
			tours: shown.proposal.tours.map((tour) => ({
				assetId: tour.assetId,
				poiIds: tour.stops.map((stop) => stop.poiId),
			})),
		})
	}
	// Dragged (or moved) back to the proposed order: nothing left to undo.
	const reorder = (assetId: string, poiIds: string[]) => {
		const proposed = result?.proposal.tours
			.find((tour) => tour.assetId === assetId)
			?.stops.map((stop) => stop.poiId)
		if (proposed?.every((poiId, index) => poiId === poiIds[index])) ordering.restore(assetId)
		else ordering.reorder(assetId, poiIds)
	}

	return {
		rows,
		choices,
		filters,
		...shownSel,
		selectedMoyens,
		selectedPois,
		setPickedMoyens,
		setPickedPois,
		// A tick changed or a proposal computed: closing would lose them.
		touched: picks.touched || result !== null,
		view,
		ordering: { ...ordering, reorder },
		colors: routing.colors,
		starts: new Map((positions ?? []).map((position) => [position.assetId, position])),
		currentLines: routing.cards.flatMap((card) =>
			card.currentLine && view?.cards.some((c) => c.assetId === card.assetId)
				? [{ assetId: card.assetId, geometry: card.currentLine }]
				: [],
		),
		status: {
			applyFailed: apply.isError,
			stale,
			loadFailed,
			proposeFailed: propose.isError,
			computing: propose.isPending,
		},
		applying: apply.isPending,
		canApply: !apply.isPending && !propose.isPending && (view?.changeCount ?? 0) > 0,
		canPropose: !propose.isPending && !loading && !loadFailed && shownSel.assetIds.length > 0,
		propose: () => compute({ operationId, assetIds: shownSel.assetIds, poiIds: shownSel.poiIds }),
		recompute: () => result && compute(result.input),
		back,
		confirm,
	}
}

export type DistributionFlow = ReturnType<typeof useDistributionFlow>

function useDistributionPicks(
	rows: ReturnType<typeof moyenRows>,
	choices: ReturnType<typeof poiChoices>,
	assetId: string | undefined,
) {
	// Null until the first change: the default follows the data as it loads.
	const [pickedMoyens, setPickedMoyens] = useState<Set<string> | null>(null)
	const [pickedPois, setPickedPois] = useState<Set<string> | null>(null)
	const selectedMoyens =
		pickedMoyens ??
		new Set(assetId ? [assetId] : rows.filter((row) => !row.blocked).map((row) => row.id))
	// Adding to one Tournée starts empty: the point is to pick which POI to add.
	const selectedPois =
		pickedPois ??
		new Set(assetId ? [] : choices.filter((poi) => poi.state === 'free').map((poi) => poi.id))
	return {
		setPickedMoyens,
		setPickedPois,
		selectedMoyens,
		selectedPois,
		touched: pickedMoyens !== null || pickedPois !== null,
	}
}
