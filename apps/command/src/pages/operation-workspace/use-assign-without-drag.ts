import { useTranslation } from 'react-i18next'

import type { AssignPickerHandler } from './assign-picker'
import {
	type AssignPickerLabels,
	NEW_TEMPORARY_ASSET,
	assetSectionsForMember,
	personSectionsForAsset,
} from './assign-picker-options'
import type { AssetRow, MemberRow, TeamRow } from './dialogs'

// « Affecter » without dragging, from a Moyen and from an unassigned member.
// Same mutations as the drop, so the server, the temporary-Moyen cleanup and
// its messages are the drag's own. Absent for an Observateur (as the drag is).
export function useAssignWithoutDrag(input: {
	enabled: boolean
	members: MemberRow[]
	activeAssignments: { userId: string | null; assetId: string }[]
	assets: AssetRow[]
	teams: TeamRow[]
	onAssign: (userId: string, assetId: string) => void
	onCreateTemporaryAsset: (userId: string) => void
}) {
	const { t } = useTranslation()
	const labels: AssignPickerLabels = {
		unassigned: t('workspace.equipes.unassignedMembers'),
		onBoard: t('workspace.equipes.assignOnBoard'),
		onAsset: (name) => t('workspace.equipes.assignOnAsset', { name }),
		noTeam: t('workspace.equipes.noTeam'),
		newTemporaryAsset: t('workspace.equipes.assignNewTemporaryAsset'),
	}

	function forAsset(assetId: string): AssignPickerHandler | null {
		if (!input.enabled) return null
		return {
			sections: () =>
				personSectionsForAsset({
					assetId,
					members: input.members,
					activeAssignments: input.activeAssignments,
					assets: input.assets,
					labels,
				}),
			onPick: (userId) => input.onAssign(userId, assetId),
		}
	}

	function forMember(userId: string): AssignPickerHandler | null {
		if (!input.enabled) return null
		return {
			sections: () => assetSectionsForMember({ teams: input.teams, assets: input.assets, labels }),
			onPick: (value) =>
				value === NEW_TEMPORARY_ASSET
					? input.onCreateTemporaryAsset(userId)
					: input.onAssign(userId, value),
		}
	}

	return { forAsset, forMember }
}
