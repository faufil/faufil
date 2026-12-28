import { type CollisionDetection, pointerWithin, rectIntersection } from '@dnd-kit/core'

// Which droppables a given drag is even allowed to land on, for the precise
// pointer-hover pass (`pointerWithin` below). A Moyen goes onto a Team (a move to
// that Team) or onto another Moyen (a reorder within the same périmètre,
// `handleDragEnd` tells the two apart by comparing `teamId`); a User
// only onto a Moyen or onto a temporary-Moyen zone; a Team only onto another
// Team (a reorder). `equipes-panel.tsx`'s `handleDragEnd` already encodes
// exactly these pairs — this is the same table, applied one step earlier so an
// impossible pair is never *elected* in the first place.
const ACCEPTED_DROP_TYPES: Record<string, string[]> = {
	asset: ['team', 'asset'],
	user: ['asset', 'temp-team'],
	team: ['team'],
}

// The coarser table for the `rectIntersection` **fallback** only (no
// precise pointer hit — a gutter between zones, or a keyboard-driven drag with no
// pointer at all). Deliberately narrower than the table above: a Moyen drag never
// falls back onto another specific Moyen row, only onto a Team. Landing precisely on
// one Moyen among several for a *reorder* is exactly the kind of fine targeting a
// fallback pass has no business attempting — `rectIntersection` ranks by
// intersection *ratio*, and a small Moyen row can out-rank its much larger enclosing
// Team on a tiny, imprecise overlap, electing the wrong Moyen for what the operator
// most likely meant as a plain move into that Team. The precise `pointerWithin` pass
// above is where reordering is meant to happen.
const FALLBACK_DROP_TYPES: Record<string, string[]> = {
	asset: ['team'],
	user: ['asset', 'temp-team'],
	team: ['team'],
}

function dndType(data: { current: unknown }): string | undefined {
	return (data.current as { type?: string } | undefined)?.type
}

// dnd-kit's default (`rectIntersection`) scores each droppable against the
// *dragged row's* rect. The Équipes panel's rows span its full width and hang below
// and to the right of the grab handle at their top-left, so the zone that lit up was
// reliably the one under the row rather than the one under the pointer — the operator
// aimed at a Team and the Moyen landed in the next one down.
//
// Two corrections, in order:
//
//  1. Narrow the field to the droppables this drag can actually land on. Without it,
//     a User drag would see a Team compete for the pointer, which `handleDragEnd` has
//     no branch for. It also stops irrelevant zones from lighting up mid-drag.
//  2. Let `pointerWithin` pick among the survivors, so the lit zone is the one under
//     the cursor, whatever the dragged row's height or where it was grabbed. It
//     deliberately returns nothing when the pointer sits in a gutter *between* two
//     zones, which would make dropping there impossible — hence the `rectIntersection`
//     fallback. That fallback is only honest because of the panel's compact
//     `<DragOverlay>`: once an overlay is rendered dnd-kit measures *it* rather than
//     the source row, and the overlay is a small chip anchored at the grab handle, so
//     its rect no longer trails behind the pointer.
//
// A Moyen row now competes with its own enclosing Team for a Moyen
// drag (it didn't before): `pointerWithin` scores each candidate by the pointer's
// average distance to its four corners and returns the *closest* first, and a Moyen
// row is always the smaller, more tightly-fitting rect of the two whenever the
// pointer sits inside it — so aiming at a specific Moyen still elects that Moyen (a
// reorder), and only a pointer over empty Team space (no Moyen row underneath) falls
// through to the Team itself (a move). `handleDragEnd` tells a same-périmètre drop
// (reorder) from a cross-périmètre one (move) by comparing the dragged and target
// Moyen's `teamId`.
function narrowTo(args: Parameters<CollisionDetection>[0], accepted: string[] | undefined) {
	if (!accepted) return args
	return {
		...args,
		droppableContainers: args.droppableContainers.filter((container) =>
			accepted.includes(dndType(container.data) ?? ''),
		),
	}
}

export const equipesCollisionDetection: CollisionDetection = (args) => {
	const type = dndType(args.active.data) ?? ''

	const underPointer = pointerWithin(narrowTo(args, ACCEPTED_DROP_TYPES[type]))
	if (underPointer.length > 0) return underPointer

	return rectIntersection(narrowTo(args, FALLBACK_DROP_TYPES[type]))
}
