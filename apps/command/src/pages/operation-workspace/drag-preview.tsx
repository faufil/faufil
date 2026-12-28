import { ICON_COMPONENTS } from '@/components/icon-picker'
import { PersonAvatar } from '@/components/person-avatar'
import type { AssetTypeRow } from '@/components/type-dialogs'

import type { AssetRow, MemberRow, TeamRow } from './dialogs'
import type { ActiveDrag } from './use-equipes-dnd'

type AssignmentRow = { userId: string | null; userName: string; userImage: string | null }

// The preview that follows the cursor while dragging a User, Moyen or
// Team. Deliberately a compact chip rather than a clone of the source row: it
// is what dnd-kit measures for collision once an overlay exists, and a chip
// anchored at the grab handle stays under the pointer where a full-width
// clone would trail below-right of it. The source row keeps its existing
// `opacity-40` treatment in place, drawn separately by whichever row it is.
export function DragPreview({
	activeDrag,
	members,
	activeAssignments,
	teams,
	assets,
	assetTypes,
}: {
	activeDrag: ActiveDrag | null
	members: MemberRow[]
	activeAssignments: AssignmentRow[]
	teams: TeamRow[]
	assets: AssetRow[]
	assetTypes: AssetTypeRow[]
}) {
	if (!activeDrag) return null

	if (activeDrag.type === 'user') {
		const person =
			members.find((member) => member.userId === activeDrag.userId) ??
			activeAssignments.find((assignment) => assignment.userId === activeDrag.userId)
		if (!person) return null
		const name = person.userName
		return (
			<div className="flex w-fit items-center gap-2 rounded-md border bg-card px-2 py-1 shadow-lg">
				<PersonAvatar name={name} image={person.userImage} size={24} />
				<span className="max-w-48 truncate text-sm">{name}</span>
			</div>
		)
	}

	if (activeDrag.type === 'team') {
		const team = teams.find((candidate) => candidate.id === activeDrag.teamId)
		if (!team) return null
		return (
			<div className="flex w-fit items-center gap-2 rounded-md border bg-card px-2 py-1 shadow-lg">
				<span className="max-w-48 truncate text-sm font-medium">{team.name}</span>
			</div>
		)
	}

	const asset = assets.find((candidate) => candidate.id === activeDrag.assetId)
	if (!asset) return null
	const assetType = assetTypes.find((type) => type.id === asset.assetTypeId)
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a missing Type, never render `undefined`.
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck
	return (
		<div className="flex w-fit items-center gap-2 rounded-md border bg-card px-2 py-1 shadow-lg">
			<TypeIcon className="size-4 text-muted-foreground" />
			<span className="max-w-48 truncate text-sm">{asset.name}</span>
		</div>
	)
}
