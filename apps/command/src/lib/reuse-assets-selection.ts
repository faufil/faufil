// « Reprendre des moyens » : which Moyens are ticked in the dialog.

import type { AssetCopyPreview } from '@faufil/domain'

type PreviewAsset = AssetCopyPreview['assets'][number]

export interface ReuseAssetsGroup {
	key: string
	teamName: string | null
	assets: PreviewAsset[]
}

// Team by Team in the source order, then the Moyens without a Team.
export function groupPreview(preview: AssetCopyPreview): ReuseAssetsGroup[] {
	const groups: ReuseAssetsGroup[] = preview.teams.map((team) => ({
		key: team.id,
		teamName: team.name,
		assets: preview.assets.filter((asset) => asset.teamId === team.id),
	}))
	const loose = preview.assets.filter((asset) => asset.teamId === null)
	if (loose.length > 0) groups.push({ key: 'none', teamName: null, assets: loose })
	return groups.filter((group) => group.assets.length > 0)
}

// Everything is ticked, except the Moyens already in the Operation.
export function initialSelection(preview: AssetCopyPreview): Set<string> {
	return new Set(preview.assets.filter((asset) => !asset.alreadyPresent).map((asset) => asset.id))
}

export function toggleAsset(selection: ReadonlySet<string>, id: string): Set<string> {
	const next = new Set(selection)
	if (!next.delete(id)) next.add(id)
	return next
}

export type GroupState = 'all' | 'some' | 'none'

export function groupState(selection: ReadonlySet<string>, group: ReuseAssetsGroup): GroupState {
	const ticked = group.assets.filter((asset) => selection.has(asset.id)).length
	if (ticked === 0) return 'none'
	return ticked === group.assets.length ? 'all' : 'some'
}

// A Team box ticks all its Moyens, or unticks them all when they already are.
export function toggleGroup(selection: ReadonlySet<string>, group: ReuseAssetsGroup): Set<string> {
	const next = new Set(selection)
	const untick = groupState(selection, group) === 'all'
	for (const asset of group.assets) {
		if (untick) next.delete(asset.id)
		else next.add(asset.id)
	}
	return next
}

// The Organizations one may take Moyens back for: every participating one for an
// Admin, their own for an Éditeur, none otherwise.
export function copyOrganizationsOf(
	organizations: { id: string; name: string }[] | undefined,
	membership: { role: string; organizationId: string | null } | null,
): { id: string; name: string }[] {
	const all = (organizations ?? []).map(({ id, name }) => ({ id, name }))
	if (membership?.role === 'ADMIN') return all
	if (membership?.role === 'EDITOR')
		return all.filter((org) => org.id === membership.organizationId)
	return []
}
