import type { IconName } from '@faufil/domain'

import type { PoiCreationPayload, PoiTypeOption } from './poi-creation-flow'

// The optimistic half of POI creation, as a pure layer.
//
// Made the flow write nothing before the final confirmation. That invariant stays,
// but it left creation invisible until the map refetched: a responder taps « Créer », the
// map does not change, and there is no way to tell a slow network from a lost point. This
// module holds the provisional marker between those two moments.
//
// The subtle part is the *end* of a provisional marker's life, not its start. Removing it
// when the mutation resolves is the obvious move and the wrong one: the real POI only
// exists on the map once the list query has refetched, so the marker would vanish and
// come back — a flicker in the exact spot the user is looking at, or worse, a gap that
// reads as "it failed". A provisional therefore survives its own success and is only
// dropped once the server's POI is actually in the rendered set (`reconcilePendingPois`).
// Between the two it is a marker the user cannot distinguish from a real one, which is
// the point.

export interface PendingPoi {
	// Client-side identity, distinct from any server id. Two creations in quick
	// succession must be two markers, so nothing here may be keyed on position or name.
	clientId: string
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
	// Kept so « Réessayer » can replay the identical creation without asking the user to
	// type anything again — payload *and* the Type, since the retry has to redraw the
	// same marker and the sheet that knew the Type is long closed.
	payload: PoiCreationPayload
	poiType: PendingPoiType
	// 'sending'  — the request is in flight.
	// 'settling' — the server answered and gave us `createdPoiId`; we are waiting for
	//              that POI to appear in the map's own data before standing down.
	status: 'sending' | 'settling'
	createdPoiId?: string
}

// What a provisional marker and its messages need of a Type; this runs no picker.
export type PendingPoiType = Pick<PoiTypeOption, 'icon' | 'color' | 'name'>

export interface FailedPoiCreation {
	clientId: string
	name: string
	// Everything a retry needs — retrying must not re-open the sheet.
	payload: PoiCreationPayload
	poiType: PendingPoiType
}

// ~2.4s, the ticket's own figure: long enough to read a short name, short enough that a
// second creation is not held up behind it.
export const POI_TOAST_DURATION_MS = 2400

export function beginPendingPoi(
	pendings: readonly PendingPoi[],
	clientId: string,
	payload: PoiCreationPayload,
	poiType: PendingPoiType,
	dangerousColor: string,
): PendingPoi[] {
	return [
		...pendings,
		{
			clientId,
			name: payload.name,
			lat: payload.lat,
			lon: payload.lon,
			icon: poiType.icon,
			// A dangerous POI is read at a glance by its color; the provisional marker has
			// to carry the same signal, or the one POI where a mistake matters most is the
			// one that looks ordinary while it is being created.
			color: payload.dangerous ? dangerousColor : poiType.color,
			payload,
			poiType,
			status: 'sending',
		},
	]
}

// The server answered. The marker deliberately stays on the map — see the note above on
// why removing it here would flicker.
export function settlePendingPoi(
	pendings: readonly PendingPoi[],
	clientId: string,
	createdPoiId: string,
): PendingPoi[] {
	return pendings.map((pending) =>
		pending.clientId === clientId
			? { ...pending, status: 'settling' as const, createdPoiId }
			: pending,
	)
}

// The real POI is now in the rendered set, so the stand-in has nothing left to do. Called
// with whatever ids the map is actually drawing, not with what the mutation returned.
export function reconcilePendingPois(
	pendings: readonly PendingPoi[],
	serverPoiIds: ReadonlySet<string>,
): PendingPoi[] {
	return pendings.filter(
		(pending) => !(pending.createdPoiId !== undefined && serverPoiIds.has(pending.createdPoiId)),
	)
}

// A failure removes the provisional marker outright: leaving it would be a POI that looks
// created and is not — the failure mode this whole ticket exists to prevent. What the
// user gets instead is the warning, carrying enough to retry.
export function failPendingPoi(
	pendings: readonly PendingPoi[],
	clientId: string,
): { pendings: PendingPoi[]; failure: FailedPoiCreation | null } {
	const failed = pendings.find((pending) => pending.clientId === clientId)
	return {
		pendings: pendings.filter((pending) => pending.clientId !== clientId),
		failure: failed
			? { clientId, name: failed.name, payload: failed.payload, poiType: failed.poiType }
			: null,
	}
}

// What the map draws for a provisional marker. Not a POI: it carries no `poiId`, so the
// tap handler and destination assignment — both keyed on that id — cannot reach it. That
// is enforced here rather than by a check at each call site, so a future consumer of the
// marker source inherits the same guarantee.
export interface PendingPoiMarkerInput {
	clientId: string
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
}

// The marker slice only, so the POI being filled in rides along.
export function pendingPoiMarkers(pendings: readonly PendingPoiMarkerInput[]) {
	return pendings.map(({ clientId, name, lat, lon, icon, color }) => ({
		clientId,
		name,
		lat,
		lon,
		icon,
		color,
	}))
}
