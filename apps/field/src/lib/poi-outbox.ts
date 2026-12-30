import type {
	IconName,
	MessageLocationInput,
	MessageMention,
	MessageTargetType,
} from '@faufil/domain'

import type { PoiCreationPayload } from './poi-creation-flow'
import { type QueuedAttachment, isAttachmentLaneEntry } from './queued-attachment'
import type { RecordsDepositEntry } from './received-records/deposit'
import type { SoloExtendEntry } from './solo-extend'
import { pickNext } from './sos-priority'
import type { TourAdvanceEntry } from './tour-advance-outbox'

// POI creations that have not reached the server yet. Before it, every mutation
// except position reports went out with no queue, no resume and no persistence: a POI
// created in a dead zone was simply lost.
//
// Generalised beyond POI: every write point in `OutboxEntry` below shares
// the same order/bounding/deduplication/give-up rules that protect a point placed in a dead zone.
//
// Everything here is pure (persistence and network: poi-outbox-store.ts, useFieldOutbox.ts):
// order, bounding, deduplication and when an entry gives up, provable without a device.

export type OutboxEntryStatus =
	// Waiting for a chance to go out.
	| 'pending'
	// A request is in flight right now. Persisted as such on purpose: if the app dies
	// here, the next launch must know the outcome is *unknown*, not that it failed.
	| 'sending'
	// Gave up for a reason retrying cannot fix. Stays visible until acknowledged.
	| 'failed'

export interface OutboxEntryBase {
	// The outbox's own bookkeeping key. For the two kinds that create a new server row
	// (`poi-create`, `poi-self-assign`, `message-send`) this is *also* the row's own id,
	// fixed before the first attempt so a resend is the same row rather than a second one
	// (see each entry's own comment). For the others it is a fresh id that only ever
	// identifies this queue entry — the write itself is idempotent on its own target id.
	id: string
	// Carried on every kind, even the ones that don't need it to build their request, so
	// the drain loop can invalidate the one query each kind changes without a second
	// lookup, and so a screen can filter `entries` down to its own Operation.
	operationId: string
	// Ordering key. Writes go out in the order they were made (an SOS first) — three
	// points along a route keep their order, or the PC's Journal would be shuffled.
	createdAt: number
	status: OutboxEntryStatus
	attempts: number
	// Why it gave up, for the message shown to its author.
	failureReason?: string
}

export interface PoiCreateEntry extends OutboxEntryBase {
	kind: 'poi-create'
	payload: PoiCreationPayload
	// Marker appearance, so a queued POI can be drawn across a restart without waiting for
	// the POI Type catalog to load.
	icon: IconName
	color: string
}

// self-service status change (`asset.setMyStatus`), the write that
// motivated this generalisation: going `unavailable` offline must neither disable the
// status commands forever (the `isPending`/`isPaused` trap, see useFieldOutbox.ts) nor
// wait for the server to cut position emission (see usePositionTracking.ts's own
// `cutEmissionNow`, called immediately and independently of this entry ever draining).
export interface AssetSetStatusEntry extends OutboxEntryBase {
	kind: 'asset-set-status'
	statusId: string
	pause?: boolean // A Pause, dropped once an SOS made after it lands (sos-priority.ts)
}

// "Je suis arrivé" — idempotent server-side on `id` (`markArrived` is a no-op once the
// dispatch has ended): `poiAssignmentId` already is the stable key.
// `detected`: sent by the phone's proximity detection, not the button.
export interface PoiMarkArrivedEntry extends OutboxEntryBase {
	kind: 'poi-mark-arrived'
	poiAssignmentId: string
	detected?: boolean
}

// The automatic "J'ai vu" (usePoiAcknowledgeOnView) — same idempotent-on-id shape
// as markArrived above.
export interface PoiAcknowledgeEntry extends OutboxEntryBase {
	kind: 'poi-acknowledge'
	poiAssignmentId: string
}

// "Annuler" — same idempotent-on-id shape as markArrived above.
export interface PoiUnassignEntry extends OutboxEntryBase {
	kind: 'poi-unassign'
	poiAssignmentId: string
}

// "M'assigner" — unlike unassign/markArrived/acknowledge this *creates* a new
// POI Assignment row, so like poi-create it needs its own id fixed before the first
// attempt (`poiAssignment.assign`'s now-optional `id`) for a resend to land on the
// same dispatch rather than opening a second one.
export interface PoiSelfAssignEntry extends OutboxEntryBase {
	kind: 'poi-self-assign'
	poiId: string
	assetId: string
}

// The field's one upstream channel. Also creates a new row, so `id` is fixed
// before the first attempt, same reasoning as poi-self-assign above.
//
// Carries the *resolved* target, decided once at compose time and frozen
// here, so an entry drained hours later sends to the fil it was addressed to rather than
// re-deriving it from a citation that may no longer resolve the same way.
// Carries the writer's cached position and that reading's own timestamp
// (epoch ms, not a `Date`, which a JSON round trip turns into a string; `message.send`'s
// `capturedAt` is `z.coerce.date()`). Both fields are omitted together: no cached reading
// yet, or the composer knew it was in Pause (the server enforces it anyway).
export interface MessageSendEntry extends OutboxEntryBase {
	kind: 'message-send'
	targetType: MessageTargetType
	targetOrganizationId?: string
	targetTeamId?: string
	targetAssetId?: string
	text: string
	replyToMessageId?: string
	lat?: number
	lon?: number
	capturedAt?: number
	attachments?: QueuedAttachment[] // Sent by its own lane, never by `nextToSend`
	location?: MessageLocationInput // Frozen when written
	mentions?: MessageMention[]
}

// A `message-send` entry persisted by an older version — always `targetType: 'asset'`,
// carrying only `targetAssetId`. Kept solely so `migratePersistedOutboxEntries` below has
// something to type its input as; nothing else in this app ever constructs or reads one.
interface LegacyMessageSendEntry extends OutboxEntryBase {
	kind: 'message-send'
	targetAssetId: string
	text: string
	replyToMessageId?: string
}

// The crew member's SOS (`alert.raiseSos`). Carries nothing but its
// Operation: the server resolves the Moyen from the caller's own Assignment, and the
// procedure is idempotent per Moyen, so a resend never opens a second Alerte. Queued
// offline rather than refused: the screen reads this entry's presence to say, honestly,
// "SOS en attente de réseau" instead of pretending it left.
export interface SosRaiseEntry extends OutboxEntryBase {
	kind: 'sos-raise'
}

// « Tout va bien » answered on the phone (`soloOuting.checkIn`). `id` is
// the client identifier that makes a replay count once; `capturedAt` is when the person
// answered, so a Check-in made in a dead zone and delivered hours later keeps its own time.
export interface SoloCheckInEntry extends OutboxEntryBase {
	kind: 'solo-check-in'
	soloOutingId: string
	capturedAt: number
}

// « Terminer la sortie » (`soloOuting.end`): queued rather than refused, because a person
// who ends their Sortie in a dead zone must not see the server raise an Alerte at the deadline.
export interface SoloEndEntry extends OutboxEntryBase {
	kind: 'solo-end'
	soloOutingId: string
}

export type OutboxEntry =
	| SoloCheckInEntry
	| SoloEndEntry
	| SoloExtendEntry
	| PoiCreateEntry
	| AssetSetStatusEntry
	| PoiMarkArrivedEntry
	| PoiAcknowledgeEntry
	| PoiUnassignEntry
	| PoiSelfAssignEntry
	| MessageSendEntry
	| SosRaiseEntry
	| TourAdvanceEntry
	| RecordsDepositEntry

// Upgrades a `message-send` entry read straight out of storage
// (poi-outbox-store.ts's own `JSON.parse`, which vouches for nothing) to the
// resolved-target shape above. Called once per load, so every downstream reader — the
// drain's own send, this file's dedup — only ever sees one shape rather than each having
// to know both. A phone mid-upgrade with an already-queued reply must not have its entry
// break the drain or resurrect a picker; it simply keeps going to the caller's own Moyen,
// exactly what it was always going to do before this ticket.
export function migratePersistedOutboxEntries(
	rawEntries: readonly (OutboxEntry | LegacyMessageSendEntry)[],
): OutboxEntry[] {
	return rawEntries.map((entry) => {
		if (entry.kind === 'message-send' && !('targetType' in entry)) {
			const { targetAssetId, ...rest } = entry
			return { ...rest, targetType: 'asset', targetAssetId }
		}
		return entry
	})
}

// Bounded so a long stretch without coverage cannot grow this without limit. Unlike the
// position queue, which drops its oldest, every write here is a deliberate act and the
// oldest is worth no less than the newest. No age-based eviction either: a message
// written three days ago in a dead zone is still the message its author meant to send.
// Failed entries do not count, and an SOS, a « Tout va bien » and the end of a
// Sortie are accepted past the limit: refusing one on the phone is worse than a long queue.
export const MAX_OUTBOX_ENTRIES = 200
const ALWAYS_ACCEPTED_KINDS: ReadonlySet<OutboxEntry['kind']> = new Set([
	'sos-raise',
	'solo-check-in',
	'solo-end',
	'records-deposit',
])

export type OverflowOutcome =
	| { accepted: true; entries: OutboxEntry[] }
	// Refused at the door, loudly. Silently dropping the oldest, as the position queue
	// does, would throw away something a person did and believed was saved: it is the
	// *new* write that is refused, and its author is told on the spot.
	| { accepted: false; entries: OutboxEntry[]; reason: 'full' }

// What makes two entries "the same intent" rather than two different ones, for the
// kinds where a duplicate is a real risk (a status drawer double-tap, a destination sheet
// double-tap while already offline). `null` means "never dedupe this kind": two POI
// creations are always distinct points, and two messages sent moments apart are two
// distinct utterances, not a repeat of the same one.
function naturalKeyOf(entry: OutboxEntry): string | null {
	switch (entry.kind) {
		case 'asset-set-status':
			return `asset-set-status:${entry.operationId}:${entry.statusId}`
		case 'poi-mark-arrived':
			return `poi-mark-arrived:${entry.poiAssignmentId}`
		case 'poi-acknowledge':
			return `poi-acknowledge:${entry.poiAssignmentId}`
		case 'poi-unassign':
			return `poi-unassign:${entry.poiAssignmentId}`
		case 'poi-self-assign':
			return `poi-self-assign:${entry.poiId}:${entry.assetId}`
		// A second press while the first is still waiting for coverage is the same SOS.
		case 'sos-raise':
			return `sos-raise:${entry.operationId}`
		case 'solo-end':
			return `solo-end:${entry.soloOutingId}`
		// A second « Naviguer » from the same point, before the first went out.
		case 'tour-advance':
			return `tour-advance:${entry.assetId}:${entry.fromDispatchId ?? ''}`
		case 'records-deposit': // One deposits every record waiting, and one more for a SOS
			return `records-deposit:${entry.operationId}:${entry.sos}`
		// Each « Tout va bien » is kept: the next deadline answered while the first
		// answer still waits for coverage is a second Check-in. Each extension adds up.
		case 'solo-check-in':
		case 'solo-extend':
		case 'poi-create':
		case 'message-send':
			return null
	}
}

export function enqueueEntry(entries: readonly OutboxEntry[], entry: OutboxEntry): OverflowOutcome {
	const key = naturalKeyOf(entry)
	// Already queued or in flight — the same intent reaching the outbox twice (a
	// double-tap while offline), not a new one. A `failed` entry does not block a fresh
	// attempt: it already gave up and is waiting to be dismissed, not still trying.
	if (
		key &&
		entries.some((candidate) => candidate.status !== 'failed' && naturalKeyOf(candidate) === key)
	) {
		return { accepted: true, entries: [...entries] }
	}
	const waiting = entries.filter((candidate) => candidate.status !== 'failed').length
	if (waiting >= MAX_OUTBOX_ENTRIES && !ALWAYS_ACCEPTED_KINDS.has(entry.kind)) {
		return { accepted: false, entries: [...entries], reason: 'full' }
	}
	return { accepted: true, entries: [...entries, entry] }
}

// The next entry to send, one at a time: a waiting SOS first, then oldest first,
// order is a guarantee here. A message with files is not one of them.
export function nextToSend(entries: readonly OutboxEntry[]): OutboxEntry | null {
	return pickNext(
		entries.filter((entry) => entry.status === 'pending' && !isAttachmentLaneEntry(entry)),
	)
}

// Whether the queue currently holds anything still on its way out (waiting or
// in flight). `useFieldOutbox.ts`'s `submit` reads this before taking its direct-send
// fast path: attempting a send while an older entry is still queued or mid-flight can
// land this one first, which is exactly the reordering the outbox exists to prevent. A
// `failed` entry does not count — `nextToSend` never resends one on its own, so a fresh
// write racing ahead of a dead entry reorders nothing real.
export function hasOutstandingEntries(entries: readonly OutboxEntry[]): boolean {
	return entries.some((entry) => entry.status !== 'failed' && !isAttachmentLaneEntry(entry))
}

// Whether something is already mid-flight, whichever mechanism put it there: a
// drain-originated send (the loop's own sequential invariant already prevents two of those
// overlapping) or the fast path's own registered attempt (`useFieldOutbox.submit`'s and
// `usePoiCreationSubmission`'s direct-send guard, visible here now that both register in
// this same queue instead of bypassing it). `drain()` checks this before *starting* a new
// send — `nextToSend` on its own already skips a `sending` entry to find the next
// *candidate*, but does not say whether it is safe to act on that candidate yet; without
// this, a queued write could reach the server while an unrelated fast-path send is still
// awaiting its own response, racing it exactly like the bug this ticket closes.
export function isSendInFlight(entries: readonly OutboxEntry[]): boolean {
	return entries.some((entry) => entry.status === 'sending' && !isAttachmentLaneEntry(entry))
}

export function markSending(entries: readonly OutboxEntry[], id: string): OutboxEntry[] {
	return entries.map((entry) =>
		entry.id === id
			? { ...entry, status: 'sending' as const, attempts: entry.attempts + 1 }
			: entry,
	)
}

// It reached the server. The entry leaves the outbox entirely — its target (the POI, the
// Asset's status, the dispatch, the message) is now the server's, read from the ordinary
// list/query like any other.
export function markSent(entries: readonly OutboxEntry[], id: string): OutboxEntry[] {
	return entries.filter((entry) => entry.id !== id)
}

// A network failure is not a failure of the write: it goes back to 'pending' and waits
// for the next opportunity, with no attempt cap. The point of the queue is that a
// responder in a dead zone for an hour still gets their writes through.
export function markRetryable(entries: readonly OutboxEntry[], id: string): OutboxEntry[] {
	return entries.map((entry) =>
		entry.id === id ? { ...entry, status: 'pending' as const } : entry,
	)
}

// Refused for a reason retrying cannot fix — right revoked, target deleted meanwhile,
// Operation closed. It must not loop: it stops, stays visible, and says why.
export function markFailed(
	entries: readonly OutboxEntry[],
	id: string,
	failureReason: string,
): OutboxEntry[] {
	return entries.map((entry) =>
		entry.id === id ? { ...entry, status: 'failed' as const, failureReason } : entry,
	)
}

// Its author changes their mind before it goes out. Only while it is still waiting: once
// a request is in flight the outcome is unknown, and dropping the entry then is precisely
// how a write gets applied server-side with nothing left locally to reconcile it against.
export function cancelEntry(
	entries: readonly OutboxEntry[],
	id: string,
): { entries: OutboxEntry[]; cancelled: boolean } {
	const entry = entries.find((candidate) => candidate.id === id)
	if (!entry || entry.status === 'sending') return { entries: [...entries], cancelled: false }
	return { entries: entries.filter((candidate) => candidate.id !== id), cancelled: true }
}

// Dismissing a definitively-failed entry — the acknowledgement, not a cancellation.
export function dismissFailed(entries: readonly OutboxEntry[], id: string): OutboxEntry[] {
	return entries.filter((entry) => !(entry.id === id && entry.status === 'failed'))
}

// A process that died mid-request left an entry as 'sending' forever. On the next launch
// the outcome is unknown — but not unknowable: for the kinds that create a row, the id was
// fixed before the first attempt, so resending is the same row; for the others the target
// write is idempotent on its own id. Going back to 'pending' is therefore both safe and
// the only option that does not lose the write.
export function recoverInterruptedSends(entries: readonly OutboxEntry[]): OutboxEntry[] {
	return entries.map((entry) =>
		entry.status === 'sending' ? { ...entry, status: 'pending' as const } : entry,
	)
}

// What the map draws — `poi-create` entries only, the one kind with a marker to show.
// `failed` entries are included: a creation that will never go out on its own must stay
// on screen until its author deals with it, not disappear quietly.
export interface OutboxMarker {
	clientId: string
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
	// Drives the explicit "not synced" mark, distinct from the provisional marker: that
	// one means "any second now", this one means "the PC cannot see this".
	unsynced: true
	failed: boolean
}

export function outboxMarkers(entries: readonly OutboxEntry[]): OutboxMarker[] {
	return entries
		.filter((entry): entry is PoiCreateEntry => entry.kind === 'poi-create')
		.sort((a, b) => a.createdAt - b.createdAt)
		.map((entry) => ({
			clientId: entry.id,
			name: entry.payload.name,
			lat: entry.payload.lat,
			lon: entry.payload.lon,
			icon: entry.icon,
			color: entry.color,
			unsynced: true as const,
			failed: entry.status === 'failed',
		}))
}
