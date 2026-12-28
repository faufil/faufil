import type { ClientRect, CollisionDetection } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'

import { equipesCollisionDetection } from './equipes-dnd-collision'

type Args = Parameters<CollisionDetection>[0]

function rect(top: number, left: number, width: number, height: number): ClientRect {
	return {
		top,
		left,
		width,
		height,
		bottom: top + height,
		right: left + width,
	}
}

interface Zone {
	id: string
	type: string
	rect: ClientRect
}

// The panel's real geometry, reduced to what collision detection actually reads:
// a full-width Team box with two Moyen rows stacked inside it, and a second Team
// box below. Every row is ~40px tall and spans the panel, which is exactly the
// shape that made `rectIntersection` elect the zone *under* the dragged row.
const TEAM_ALPHA = rect(100, 0, 300, 130)
const MOYEN_A = rect(110, 4, 292, 40)
const MOYEN_B = rect(155, 4, 292, 40)
const TEAM_BRAVO = rect(250, 0, 300, 130)
const MOYEN_C = rect(260, 4, 292, 40)
// The "Déposer ici — sans équipe" strip, which only a User drag may target.
const TEMP_ZONE = rect(400, 0, 300, 30)

const ZONES: Zone[] = [
	{ id: 'team-drop:alpha', type: 'team', rect: TEAM_ALPHA },
	{ id: 'asset-drop:a', type: 'asset', rect: MOYEN_A },
	{ id: 'asset-drop:b', type: 'asset', rect: MOYEN_B },
	{ id: 'team-drop:bravo', type: 'team', rect: TEAM_BRAVO },
	{ id: 'asset-drop:c', type: 'asset', rect: MOYEN_C },
	{ id: 'temp-team-drop:none', type: 'temp-team', rect: TEMP_ZONE },
]

function centerOf(target: ClientRect) {
	return { x: target.left + target.width / 2, y: target.top + target.height / 2 }
}

function buildArgs({
	activeType,
	pointer,
	// The rect dnd-kit scores in `rectIntersection` — the dragged row before the fix,
	// the compact DragOverlay chip after it. Defaults to a small chip sitting on
	// the pointer, which is the post-fix reality.
	collisionRect,
	zones = ZONES,
}: {
	activeType: string
	pointer: { x: number; y: number } | null
	collisionRect?: ClientRect
	zones?: Zone[]
}): Args {
	const droppableRects = new Map(zones.map((zone) => [zone.id, zone.rect]))
	return {
		active: {
			id: 'active',
			data: { current: { type: activeType } },
			rect: { current: { initial: null, translated: null } },
		},
		collisionRect: collisionRect ?? rect(pointer?.y ?? 0, pointer?.x ?? 0, 8, 8),
		droppableRects,
		droppableContainers: zones.map((zone) => ({
			id: zone.id,
			data: { current: { type: zone.type } },
			rect: { current: zone.rect },
			// Unused by pointerWithin/rectIntersection, but part of the container shape.
			disabled: false,
			key: zone.id,
			node: { current: null },
		})),
		pointerCoordinates: pointer,
	} as unknown as Args
}

describe('equipesCollisionDetection', () => {
	it('elects the Moyen under the pointer, not the one the dragged row overlaps', () => {
		// The operator aims at the *first* Moyen of Team Alpha. Before the fix the dragged
		// row's rect stretched down over Moyen B and won on intersection area; the
		// pointer, however, has always been squarely inside Moyen A.
		const collisions = equipesCollisionDetection(
			buildArgs({
				activeType: 'user',
				pointer: centerOf(MOYEN_A),
				// The old, offending geometry: a full-width row hanging below the grab point.
				collisionRect: rect(MOYEN_A.top, MOYEN_A.left, 292, 90),
			}),
		)

		expect(collisions[0]?.id).toBe('asset-drop:a')
	})

	it('follows the pointer to the neighbouring Moyen without the dragged rect moving', () => {
		const overB = equipesCollisionDetection(
			buildArgs({ activeType: 'user', pointer: centerOf(MOYEN_B) }),
		)
		expect(overB[0]?.id).toBe('asset-drop:b')

		const overC = equipesCollisionDetection(
			buildArgs({ activeType: 'user', pointer: centerOf(MOYEN_C) }),
		)
		expect(overC[0]?.id).toBe('asset-drop:c')
	})

	it('never offers the enclosing Team to a User drag, even with the pointer inside it', () => {
		// A Moyen row sits inside its Team box, so the pointer is geometrically within
		// both. Filtering by what the drag can land on removes the ambiguity outright:
		// a User has no Team→User branch in handleDragEnd, so the Team must not compete.
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'user', pointer: centerOf(MOYEN_A) }),
		)

		expect(collisions.map((collision) => collision.id)).toEqual(['asset-drop:a'])
	})

	// A Moyen dragged onto another specific Moyen row now elects that
	// row (a reorder — or, if the two belong to different Teams, handleDragEnd reads
	// it as a move into the target's Team), not the enclosing Team.
	it('elects the Moyen under the pointer, not its enclosing Team, when a Moyen is dragged onto it', () => {
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'asset', pointer: centerOf(MOYEN_C) }),
		)

		expect(collisions[0]?.id).toBe('asset-drop:c')
	})

	// A Moyen dropped in Team space that isn't over any specific Moyen row (e.g. the
	// gap below the last row) still elects the Team itself — the plain move-to-Team
	// gesture, unchanged.
	it('elects the Team when a Moyen is dragged into empty Team space, not over any row', () => {
		const emptyTeamSpace = { x: 150, y: 340 } // inside Team Bravo, below Moyen C's row
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'asset', pointer: emptyTeamSpace }),
		)

		expect(collisions[0]?.id).toBe('team-drop:bravo')
	})

	it('never offers a temporary-Moyen zone to a Moyen drag', () => {
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'asset', pointer: centerOf(TEMP_ZONE) }),
		)

		expect(collisions).toHaveLength(0)
	})

	it('offers the temporary-Moyen zone to a User drag', () => {
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'user', pointer: centerOf(TEMP_ZONE) }),
		)

		expect(collisions[0]?.id).toBe('temp-team-drop:none')
	})

	// A Team drag (reordering the Coordination panel's Team boxes
	// themselves) only ever lands on another Team, never on a Moyen row inside it,
	// even when the pointer sits precisely over one.
	it('never offers a Moyen to a Team drag, even with the pointer inside one', () => {
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'team', pointer: centerOf(MOYEN_C) }),
		)

		expect(collisions[0]?.id).toBe('team-drop:bravo')
		expect(collisions.map((collision) => collision.id)).not.toContain('asset-drop:c')
	})

	it('never offers a temporary-Moyen zone to a Team drag', () => {
		const collisions = equipesCollisionDetection(
			buildArgs({ activeType: 'team', pointer: centerOf(TEMP_ZONE) }),
		)

		expect(collisions).toHaveLength(0)
	})

	it('falls back to rect intersection when the pointer sits in a gutter', () => {
		// y=245 is below Team Alpha (ends at 230) and above Team Bravo (starts at 250) —
		// `pointerWithin` finds nothing there. Without a fallback the drop would be
		// impossible in the gap; with one, the overlay chip straddling Bravo picks it.
		const collisions = equipesCollisionDetection(
			buildArgs({
				activeType: 'asset',
				pointer: { x: 150, y: 245 },
				collisionRect: rect(245, 146, 8, 20),
			}),
		)

		expect(collisions[0]?.id).toBe('team-drop:bravo')
	})

	it('falls back to rect intersection when there are no pointer coordinates at all', () => {
		// The keyboard sensor drives a drag with no pointer — the fallback is what keeps
		// it working rather than collapsing to "no valid target, ever".
		const collisions = equipesCollisionDetection(
			buildArgs({
				activeType: 'asset',
				pointer: null,
				collisionRect: rect(TEAM_ALPHA.top, TEAM_ALPHA.left, 292, 40),
			}),
		)

		expect(collisions[0]?.id).toBe('team-drop:alpha')
	})
})
