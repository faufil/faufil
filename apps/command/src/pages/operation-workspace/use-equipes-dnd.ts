import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import { useState } from 'react'

import type { AssetRow, TeamRow } from './dialogs'

export type ActiveDrag =
	| { type: 'user'; userId: string }
	| { type: 'asset'; assetId: string }
	| { type: 'team'; teamId: string }

interface UseEquipesDndParams {
	assets: AssetRow[]
	assetsByTeam: Map<string, AssetRow[]>
	unassignedAssets: AssetRow[]
	teamsList: TeamRow[]
	// Each callback already closes over operationId/organizationId on the
	// caller's side (equipes-panel.tsx's own mutations) — this hook only
	// decides *which* callback fires for a given drag/drop combination.
	onMoveAssetToTeam: (assetId: string, teamId: string | null) => void
	onReorderAssets: (params: { teamId: string | null; orderedIds: string[] }) => void
	onReorderTeams: (orderedIds: string[]) => void
	onAssignUser: (userId: string, assetId: string) => void
	onCreateTemporaryAssetForUser: (userId: string, teamId: string | null) => void
}

// The Coordination panel's drag & drop orchestration (what is being
// dragged, and what each drop target combination means), pulled out of the
// panel's own render body so the DnD state machine can be read on its own.
export function useEquipesDnd(params: UseEquipesDndParams) {
	const {
		assets,
		assetsByTeam,
		unassignedAssets,
		teamsList,
		onMoveAssetToTeam,
		onReorderAssets,
		onReorderTeams,
		onAssignUser,
		onCreateTemporaryAssetForUser,
	} = params

	// What is currently being dragged, or null. The User drop zones need only the "is it a User"
	// half of this (the "sans équipe" / "ajouter à l'équipe" temporary-Moyen drop
	// zones appear during that drag and nowhere else); the overlay also needs the dragged
	// entity's identity, to name it in the `<DragOverlay>` preview.
	const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null)
	const isDraggingUser = activeDrag?.type === 'user'

	function handleDragStart(event: DragStartEvent) {
		const activeData = event.active.data.current as
			| { type: 'asset'; assetId: string }
			| { type: 'user'; userId: string }
			| { type: 'team'; teamId: string }
			| undefined
		setActiveDrag(
			activeData?.type === 'user'
				? { type: 'user', userId: activeData.userId }
				: activeData?.type === 'asset'
					? { type: 'asset', assetId: activeData.assetId }
					: activeData?.type === 'team'
						? { type: 'team', teamId: activeData.teamId }
						: null,
		)
	}

	// A Moyen dropped onto another Moyen in the *same* périmètre (its
	// own Team, or the "sans équipe" bucket) reorders; dropped onto one in a
	// *different* périmètre, it's read the same as dropping on that Team's box
	// outright (a move) — the same single grab handle drives both gestures (the
	// existing move stays intact, landing at the end of the target Team rather than
	// at the exact dropped position, same as dropping on the Team box itself).
	function handleAssetDroppedOnAsset(draggedAssetId: string, targetAssetId: string) {
		if (draggedAssetId === targetAssetId) return
		const draggedAsset = assets.find((a) => a.id === draggedAssetId)
		const targetAsset = assets.find((a) => a.id === targetAssetId)
		if (!draggedAsset || !targetAsset) return

		if (draggedAsset.teamId !== targetAsset.teamId) {
			onMoveAssetToTeam(draggedAsset.id, targetAsset.teamId)
			return
		}

		const group = draggedAsset.teamId
			? (assetsByTeam.get(draggedAsset.teamId) ?? [])
			: unassignedAssets
		const orderedIds = group.map((asset) => asset.id)
		const from = orderedIds.indexOf(draggedAssetId)
		const to = orderedIds.indexOf(targetAssetId)
		if (from === -1 || to === -1) return
		onReorderAssets({ teamId: draggedAsset.teamId, orderedIds: arrayMove(orderedIds, from, to) })
	}

	// Teams reorder among themselves; there is no "move a Team somewhere else" gesture to
	// disambiguate from (unlike a Moyen, a Team has no parent), so any Team-onto-Team drop reorders.
	function handleTeamDroppedOnTeam(draggedTeamId: string, targetTeamId: string) {
		if (draggedTeamId === targetTeamId) return
		const orderedIds = teamsList.map((team) => team.id)
		const from = orderedIds.indexOf(draggedTeamId)
		const to = orderedIds.indexOf(targetTeamId)
		if (from === -1 || to === -1) return
		onReorderTeams(arrayMove(orderedIds, from, to))
	}

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat dispatch over drag source and drop target pairs
	function handleDragEnd(event: DragEndEvent) {
		setActiveDrag(null)
		const { active, over } = event
		if (!over) return
		const activeData = active.data.current as
			| { type: 'asset'; assetId: string }
			| { type: 'user'; userId: string; fromAssetId: string | null }
			| { type: 'team'; teamId: string }
			| undefined
		const overData = over.data.current as
			| { type: 'team'; teamId: string | null }
			| { type: 'asset'; assetId: string }
			| { type: 'temp-team'; teamId: string | null }
			| undefined
		if (!activeData || !overData) return

		if (activeData.type === 'asset' && overData.type === 'asset') {
			handleAssetDroppedOnAsset(activeData.assetId, overData.assetId)
		} else if (activeData.type === 'asset' && overData.type === 'team') {
			onMoveAssetToTeam(activeData.assetId, overData.teamId)
		} else if (activeData.type === 'team' && overData.type === 'team' && overData.teamId) {
			handleTeamDroppedOnTeam(activeData.teamId, overData.teamId)
		} else if (activeData.type === 'user' && overData.type === 'asset') {
			// Dropping straight onto an existing Moyen still just assigns (unchanged).
			if (activeData.fromAssetId === overData.assetId) return
			onAssignUser(activeData.userId, overData.assetId)
		} else if (activeData.type === 'user' && overData.type === 'temp-team') {
			// The "sans équipe" (teamId null) and per-Team "ajouter à l'équipe"
			// zones: spin up a temporary personal Moyen and assign the User, whether
			// the Team is empty or not.
			onCreateTemporaryAssetForUser(activeData.userId, overData.teamId)
		}
	}

	return {
		activeDrag,
		isDraggingUser,
		handleDragStart,
		handleDragEnd,
		cancelDrag: () => setActiveDrag(null),
	}
}
