// Generic realtime channel — one tRPC subscription emitting a
// typed union of domain events instead of a dedicated subscription procedure per
// domain, built on the same `createEventBus` primitive each per-domain bus already
// used. Position was the pilot domain; Message (then still Chat d'Équipe) was
// the second migrated domain (replacing the now-deleted `message.subscribe` and
// `messaging.ts`'s `messageEventBus`). Broadcast and Upstream were later collapsed
// into this same Message; `message.*` carries a real per-row authorization
// boundary of its own (`routers/message-thread-access.ts`).
//
// App Terrain itself doesn't consume this union raw via `realtime.subscribe` (that
// stays App PC-only) — instead `routers/realtime.ts`'s `subscribeField`
// re-applies each domain's own authorization boundary above (Position/Message)
// over a single merged channel, replacing the 9 concurrent per-domain SSE
// connections App Terrain used to open (one per mounted screen, since React
// Navigation's bottom tabs don't unmount on blur) with exactly one.
//
// Every variant must carry `operationId` at the top level — `routers/realtime.ts`'s
// `subscribe` procedure filters the single shared stream down to one Operation by
// reading it generically, without needing to know each variant's other fields.
//
// Instantiated with a single literal event name (`'event'`) rather than one name per
// domain: this bus is one shared stream multiplexed by the payload's own `type` field.

import type {
	Alert,
	Asset,
	AssetCrewPlace,
	AssetPosition,
	DataOrigin,
	LogEntry,
	Message,
	MessageTargetType,
	Poi,
	PoiAssignment,
	PoiAssignmentRoute,
	Team,
	Zone,
} from '@faufil/domain'
import { createEventBus } from '@faufil/realtime'

// One fil, as stored on a message row: the target with the other two ids null.
export interface MessageThreadRef {
	targetType: MessageTargetType
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
}

// Someone's read of a fil was just recorded. No text, no position, no reader:
// the PC refetches the read receipts of the fil it shows.
export type MessageReadEvent = { type: 'message.read'; operationId: string } & MessageThreadRef

type AttachmentRemoval = Record<'operationId' | 'messageId' | 'attachmentId', string>
// POI/Zone join the channel without ever having had a dedicated subscription of their own:
// before this, an App PC mutation only invalidated the acting session's local cache and App
// Terrain polled `poi.list` every 15s. created/updated carry the full row so a client can update
// its cache in place; deleted carries only `id` + `operationId` (all that survives a hard
// delete). A Zone status change (actif ⇄ levé) is emitted as `zone.updated`, not a distinct
// variant: the row already carries the new `status`, so a client re-render is all a raised Zone
// disappearing needs, same code path as any other Zone edit.
//
// POI spreads its row at the top level like every domain above; Zone can't: its own `type`
// column (interdite/information) would collide with this union's `type` discriminant, so it nests
// the row under `zone` and lifts `operationId` up for `routers/realtime.ts`'s top-level filter.
export type RealtimeEvent =
	// `places`: each person's place while the crew is dispersed, empty
	// otherwise. App Coordination only: `subscribeField` drops it.
	| ({ type: 'asset.position.updated'; places: Array<AssetCrewPlace> } & AssetPosition)
	// The single variant for both directions (former `message.created`/
	// `broadcast.created`/`upstreamMessage.created`); `authorName` is null when the
	// author's account has since been deleted. `authorImage`: the author's
	// photo, null without one and always null for the public-link visitor.
	| ({ type: 'message.created' } & Message & {
				authorName: string | null
				authorImage: string | null
			})
	// An Admin removed one file of a Message; same audience as the Message.
	| ({ type: 'message.attachmentRemoved' } & AttachmentRemoval)
	| MessageReadEvent // A read of the fil was recorded; same audience as the fil
	// Both `kind: 'manual'` and `kind: 'system'` entries emit this same
	// variant; `logEntry.subscribe` (routers/log-entry.ts) is NOT exposed raw
	// via this shared channel for the same reason Message isn't (below) —
	// visibility is a real per-row authorization boundary re-resolved against
	// `list`'s own conditions, not a plain operationId filter.
	| ({ type: 'logEntry.created' } & LogEntry & {
				authorName: string
				authorImage: string | null
				origin: DataOrigin
			})
	| ({ type: 'poi.created' } & Poi)
	| ({ type: 'poi.updated' } & Poi)
	| { type: 'poi.deleted'; id: string; operationId: string }
	| { type: 'zone.created'; operationId: string; zone: Zone }
	| { type: 'zone.updated'; operationId: string; zone: Zone }
	| { type: 'zone.deleted'; id: string; operationId: string }
	// See `emitPoiBatchChanged`/`emitZoneBatchChanged`'s own comment.
	| { type: 'poi.batchChanged'; operationId: string }
	| { type: 'zone.batchChanged'; operationId: string }
	// Any change in the Operation's layer tree (Calque, Objet
	// de calque, Source raster). Payload-free like the batch variants: a client
	// refetches `layer.tree` on the event, whatever moved.
	| { type: 'layer.changed'; operationId: string }
	// A Tournée changed (stop added/removed/moved/pinned, deleted, or the head advanced).
	// Payload-free: App PC and App Terrain refetch `tour.list`.
	| { type: 'tour.changed'; operationId: string }
	// Asset / Team / Assignment roster changes (incl. Asset Status, which is just
	// `asset.statusId` on an `asset.updated`, not its own variant, see CONTEXT.md). Unlike
	// Broadcast/Upstream Message these carry no authorization boundary: the roster
	// (`asset.list`/`team.list`/`assignment.listActive`) is already open-read to any Operation
	// member, so they ride the raw `realtime.subscribe` channel like Position/Message rather than
	// needing a server-scoped procedure. `created`/`updated` carry the full row; `deleted` carries
	// only its id + `operationId` (the row is gone by emit time, and a client just
	// drops/refetches it). `assignment.changed` is one variant for assign / reassign / unassign:
	// a client re-fetches the affected roster query regardless of which; `assetId` is the Asset
	// now (or formerly, on unassign) involved.
	| ({ type: 'asset.created' } & Asset)
	| ({ type: 'asset.updated' } & Asset)
	| { type: 'asset.deleted'; operationId: string; id: string }
	| ({ type: 'team.created' } & Team)
	| ({ type: 'team.updated' } & Team)
	| { type: 'team.deleted'; operationId: string; id: string }
	| { type: 'assignment.changed'; operationId: string; userId: string; assetId: string | null }
	// The self-service switch's own toast event: carries the three
	// names (userName, Asset left, Asset joined) App PC's no-action toast
	// needs, same "resolve names server-side" precedent as `poiAssignment.arrived`
	// below. Separate from `assignment.changed` so its other emitters stay untouched.
	| {
			type: 'assignment.selfChanged'
			operationId: string
			userId: string
			userName: string
			fromAssetName: string | null // Null for a first Asset (no origin)
			toAssetName: string
	  }
	// POI Assignment dispatch — a Moyen newly sent to a Point d'intérêt, and the
	// field crew's "J'ai vu" acknowledgement of it. Both carry the full PoiAssignment row
	// (so `operationId` sits at the top level for the channel's own filter, and clients
	// can key off id/assetId/poiId). Like Position/Message these carry no authorization
	// boundary (listActive/listForPoi are open-read to any Operation member), so App PC
	// consumes them raw off `realtime.subscribe`. App Terrain instead consumes them
	// through `realtime.subscribeField` (the merged field channel, see
	// routers/realtime.ts) so the field never opens the raw firehose, which also
	// streams Organization-scoped positions.
	| ({ type: 'poiAssignment.created' } & PoiAssignment)
	| ({ type: 'poiAssignment.acknowledged' } & PoiAssignment)
	// Closes a pre-existing gap: unassign never emitted a live event
	// before this ticket (on either door). Carries the ended row (`endedAt`
	// now set) rather than just an id, same "full row" shape as `.created`/
	// `.acknowledged` above — a client that already holds this assignment in
	// a query result needs the fresh `endedAt` as well as its id to drop it.
	| ({ type: 'poiAssignment.unassigned' } & PoiAssignment)
	// "Je suis arrivé" (manual or auto-proximity) now also ends the
	// dispatch itself (`endedAt` set alongside `arrivedAt`) — a client already
	// listening for `.unassigned` to drop an ended row from its cache needs
	// this case too. Carries `assetName`/`destinationName` (already resolved
	// server-side for this same mutation's Journal entries) so App PC's
	// arrival toast doesn't need its own extra query, same reasoning as
	// `assignment.selfChanged` above.
	| ({ type: 'poiAssignment.arrived' } & PoiAssignment & {
				assetName: string
				destinationName: string
			})
	// A route recomputed for a moving target Asset that deviated >250m from
	// its last computed route. `PoiAssignmentRoute` carries no
	// `operationId` of its own (unlike `PoiAssignment`), so it's added explicitly to
	// satisfy this channel's generic top-level filter.
	| ({ type: 'poiAssignment.routeUpdated'; operationId: string } & PoiAssignmentRoute)
	// One variant for every Alerte state change (raised, acknowledged,
	// closed): the row is carried whole, so a client replaces it in its cache. Nested
	// under `alert` rather than spread: the row's own `state`/`cause` would not collide
	// with `type`, but the nesting keeps `operationId` lifted explicitly for the
	// channel's generic filter, like `zone.*`.
	| { type: 'alert.changed'; operationId: string; alert: Alert }
	| { type: 'meshcore.replies'; operationId: string } // Radio replies to fetch again, no payload

// On the bus only, a position carries its Moyen's Organization, read once by the
// emitter, so `subscribeField` filters without a query per phone. `toClientEvent` drops it.
type PositionOnBus = Extract<RealtimeEvent, { type: 'asset.position.updated' }> & {
	organizationId: string
}
export type RealtimeBusEvent =
	| Exclude<RealtimeEvent, { type: 'asset.position.updated' }>
	| PositionOnBus
export const realtimeEventBus = createEventBus<{ event: RealtimeBusEvent }>()

export function toClientEvent(event: RealtimeBusEvent): RealtimeEvent {
	if (event.type !== 'asset.position.updated') return event
	const { organizationId: _, ...position } = event
	return position
}

// Both emitters, `realtime.ts`'s recompute pipeline and `setManualPosition`, go through this.
// A manual placement has no places: the Moyen is where it was put.
export function emitAssetPositionUpdated(
	position: AssetPosition,
	organizationId: string,
	places: Array<AssetCrewPlace> = [],
): void {
	realtimeEventBus.emit('event', {
		type: 'asset.position.updated',
		...position,
		places,
		organizationId,
	})
}

// The App Terrain gets one point per Moyen, never the places.
export function toFieldEvent(event: RealtimeBusEvent): RealtimeEvent {
	const client = toClientEvent(event)
	if (client.type !== 'asset.position.updated') return client
	return { ...client, places: [] }
}

// POI/Zone emit helpers — co-located with the union the same way
// `emitAssetPositionUpdated` is, so `routers/poi.ts` / `routers/zone.ts` call one
// function per mutation rather than repeating the `type` literal and bus name.
export function emitPoiCreated(poi: Poi): void {
	realtimeEventBus.emit('event', { type: 'poi.created', ...poi })
}
export function emitPoiUpdated(poi: Poi): void {
	realtimeEventBus.emit('event', { type: 'poi.updated', ...poi })
}
export function emitPoiDeleted(id: string, operationId: string): void {
	realtimeEventBus.emit('event', { type: 'poi.deleted', id, operationId })
}
export function emitZoneCreated(zone: Zone): void {
	realtimeEventBus.emit('event', { type: 'zone.created', operationId: zone.operationId, zone })
}
// Also the emit for a status change (actif ⇄ levé) — see the union's comment.
export function emitZoneUpdated(zone: Zone): void {
	realtimeEventBus.emit('event', { type: 'zone.updated', operationId: zone.operationId, zone })
}
export function emitZoneDeleted(id: string, operationId: string): void {
	realtimeEventBus.emit('event', { type: 'zone.deleted', id, operationId })
}

// `importBatch.create`/`.delete` touch many POI/Zone rows at
// once (up to `IMPORT_BATCH_MAX_FEATURES`); every consumer of `poi.created`/
// `poi.updated`/`poi.deleted` only re-fetches `poi.list` on the event's
// `type` (see `use-operation-map-realtime-sync.ts`/`useMapScreenRealtime.ts`),
// never reads the payload — so a bulk change gets its own pair of variants
// (`operationId` only, no per-row payload) rather than firing one
// `poi.created`/`zone.created` per imported row.
export function emitPoiBatchChanged(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'poi.batchChanged', operationId })
}
export function emitZoneBatchChanged(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'zone.batchChanged', operationId })
}
export function emitTourChanged(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'tour.changed', operationId })
}
export function emitLayerChanged(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'layer.changed', operationId })
}
export function emitMeshcoreRepliesChanged(operationId: string): void {
	realtimeEventBus.emit('event', { type: 'meshcore.replies', operationId })
}

// Asset / Team / Assignment roster events. `asset.setMyStatus` and `asset.update`
// both use `emitAssetUpdated`: a Status change is an `asset.updated` whose `statusId` moved.
export function emitAssetCreated(asset: Asset): void {
	realtimeEventBus.emit('event', { type: 'asset.created', ...asset })
}
export function emitAssetUpdated(asset: Asset): void {
	realtimeEventBus.emit('event', { type: 'asset.updated', ...asset })
}
// Every Alerte transition (raise, acknowledge, lift) goes through here.
export function emitAlertChanged(alert: Alert): void {
	realtimeEventBus.emit('event', { type: 'alert.changed', operationId: alert.operationId, alert })
}

export function emitAssetDeleted(operationId: string, id: string): void {
	realtimeEventBus.emit('event', { type: 'asset.deleted', operationId, id })
}
export function emitTeamCreated(team: Team): void {
	realtimeEventBus.emit('event', { type: 'team.created', ...team })
}
export function emitTeamUpdated(team: Team): void {
	realtimeEventBus.emit('event', { type: 'team.updated', ...team })
}
export function emitTeamDeleted(operationId: string, id: string): void {
	realtimeEventBus.emit('event', { type: 'team.deleted', operationId, id })
}

export function emitAssignmentChanged(change: {
	operationId: string
	// Nullable at the call sites since `assignments.userId` became nullable
	// (account deletion anonymizes the row instead of deleting it). The *event* keeps
	// a non-null `userId`: it says "this User's assignment changed", which is
	// meaningless without one, so an anonymized row emits nothing rather than
	// widening every client's handler for a case none of them can act on.
	userId: string | null
	assetId: string | null
}): void {
	if (change.userId === null) return
	realtimeEventBus.emit('event', {
		type: 'assignment.changed',
		...change,
		userId: change.userId,
	})
}

// See the union's own comment on `assignment.selfChanged` above.
export function emitAssignmentSelfChanged(change: {
	operationId: string
	userId: string
	userName: string
	fromAssetName: string | null
	toAssetName: string
}): void {
	realtimeEventBus.emit('event', { type: 'assignment.selfChanged', ...change })
}

// POI Assignment dispatch just created, from `routers/poi-assignment.ts`'s `assign`.
export function emitPoiAssignmentCreated(assignment: PoiAssignment): void {
	realtimeEventBus.emit('event', { type: 'poiAssignment.created', ...assignment })
}

// "J'ai vu" acknowledgement recorded — the crew has seen the dispatch, so the
// PC side reflects it live (map / Équipes panel) without waiting on its poll.
export function emitPoiAssignmentAcknowledged(assignment: PoiAssignment): void {
	realtimeEventBus.emit('event', { type: 'poiAssignment.acknowledged', ...assignment })
}

// A dispatch just ended (`unassign`, either door). Fixes the
// pre-existing gap noted on the union's own variant above.
export function emitPoiAssignmentUnassigned(assignment: PoiAssignment): void {
	realtimeEventBus.emit('event', { type: 'poiAssignment.unassigned', ...assignment })
}

// Arrival (manual "Je suis arrivé" or auto-proximity, `markArrived`) also ends
// the dispatch and auto-changes the Asset's status; this is the live push for App PC's
// arrival toast and for any client already treating `.unassigned` as "drop this row".
export function emitPoiAssignmentArrived(
	assignment: PoiAssignment,
	names: { assetName: string; destinationName: string },
): void {
	realtimeEventBus.emit('event', { type: 'poiAssignment.arrived', ...assignment, ...names })
}

// A target Asset's movement invalidated the last computed route (>250m deviation):
// the position pipeline recomputes it and emits here, so App PC's map redraws.
export function emitPoiAssignmentRouteUpdated(
	route: PoiAssignmentRoute,
	operationId: string,
): void {
	realtimeEventBus.emit('event', { type: 'poiAssignment.routeUpdated', operationId, ...route })
}
