import { normalizeSearch } from '@/lib/moyen-filter'

import { groupAssetsByTeam } from './group-assets-by-team'

// The two lists of « Affecter », without the drag: the people a Moyen can
// take on, and the Moyens a person can join. Pure, so the order is tested once.

export interface PickerOption {
	value: string
	label: string
	detail?: string
}

export interface PickerSection {
	key: string
	title: string | null
	options: PickerOption[]
	// Shown whatever the search (« Nouveau Moyen temporaire »).
	sticky?: boolean
}

export const NEW_TEMPORARY_ASSET = 'new-temporary-asset'

export interface AssignPickerLabels {
	unassigned: string
	onBoard: string
	onAsset: (assetName: string) => string
	noTeam: string
	newTemporaryAsset: string
}

interface PickerMember {
	userId: string
	userName: string
	isPublicLinkService: boolean
}
interface PickerAssignment {
	userId: string | null
	assetId: string
}
interface PickerAsset {
	id: string
	name: string
	teamId: string | null
}

function nonEmpty(sections: PickerSection[]): PickerSection[] {
	return sections.filter((section) => section.options.length > 0)
}

// Unassigned members first, then people aboard another Moyen (choosing one moves them,
// as dragging from Moyen to Moyen does). The Moyen's own crew is not offered, nor a
// public link's service account (refused server-side).
export function personSectionsForAsset(input: {
	assetId: string
	members: readonly PickerMember[]
	activeAssignments: readonly PickerAssignment[]
	assets: readonly PickerAsset[]
	labels: AssignPickerLabels
}): PickerSection[] {
	const assetIdByUser = new Map<string, string>()
	for (const assignment of input.activeAssignments) {
		if (assignment.userId) assetIdByUser.set(assignment.userId, assignment.assetId)
	}
	const assetNameById = new Map(input.assets.map((asset) => [asset.id, asset.name]))
	const candidates = input.members.filter(
		(member) => !member.isPublicLinkService && assetIdByUser.get(member.userId) !== input.assetId,
	)
	const unassigned: PickerOption[] = []
	const onBoard: PickerOption[] = []
	for (const member of candidates) {
		const currentAssetId = assetIdByUser.get(member.userId)
		if (currentAssetId === undefined) {
			unassigned.push({ value: member.userId, label: member.userName })
		} else {
			const assetName = assetNameById.get(currentAssetId) ?? ''
			onBoard.push({
				value: member.userId,
				label: member.userName,
				detail: input.labels.onAsset(assetName),
			})
		}
	}
	return nonEmpty([
		{ key: 'unassigned', title: input.labels.unassigned, options: unassigned },
		{ key: 'on-board', title: input.labels.onBoard, options: onBoard },
	])
}

// The Moyens by Team, in the panel's order, then « Sans équipe », then a new temporary
// Moyen (the same as dropping on the « sans équipe » zone).
export function assetSectionsForMember(input: {
	teams: readonly { id: string; name: string }[]
	assets: readonly PickerAsset[]
	labels: AssignPickerLabels
}): PickerSection[] {
	const groups = groupAssetsByTeam(input.teams, input.assets).map(
		(group): PickerSection => ({
			key: group.key,
			title: group.team?.name ?? input.labels.noTeam,
			options: group.assets.map((asset) => ({ value: asset.id, label: asset.name })),
		}),
	)
	return [
		...nonEmpty(groups),
		{
			key: 'new',
			title: null,
			sticky: true,
			options: [{ value: NEW_TEMPORARY_ASSET, label: input.labels.newTemporaryAsset }],
		},
	]
}

export function filterPickerSections(sections: PickerSection[], query: string): PickerSection[] {
	const needle = normalizeSearch(query)
	if (needle === '') return sections
	const matches = (option: PickerOption) =>
		normalizeSearch(option.label).includes(needle) ||
		(option.detail !== undefined && normalizeSearch(option.detail).includes(needle))
	return sections
		.map((section) =>
			section.sticky ? section : { ...section, options: section.options.filter(matches) },
		)
		.filter((section) => section.options.length > 0)
}
