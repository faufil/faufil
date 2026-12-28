import {
	type MessageAudienceWriter,
	type MessageTargetType,
	type OperationRole,
	canWriteMessage,
} from '@faufil/domain'

// The caller's own Message identity everywhere this panel (and its two
// "Message" entry points, Équipes panel + map bubble) needs to gate a write —
// declared once here rather than as three separate inline intersections
// (messages-panel.tsx, equipes-panel.tsx, operation-map.tsx used to each
// re-type this independently).
export type MessageIdentity = MessageAudienceWriter & { role: OperationRole }

// The pure logic behind the App PC Messages panel, kept
// separate from the component so target-resolution and the write gate are
// unit-testable without rendering. `message.threads`/`message.list` hand back
// a target as `{ targetType, targetOrganizationId, targetTeamId, targetAssetId }`
// with the other two ids always null — this shape recurs everywhere in this
// panel (thread selection, quoting, the write gate), hence its own type here
// rather than importing the socle's `MessageAudienceTarget` (which also carries
// `ownerOrganizationId`, resolved separately below since the wire output doesn't
// include it for `team`/`asset`).
export interface ThreadTarget {
	targetType: MessageTargetType
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
}

// `canReadMessage`/`canWriteMessage` (packages/domain) need the target's owning
// Organization for `team`/`asset` — a join the server does at read time
// (`resolveTargetFromRow`) but the client already has for free via the Teams/
// Assets lists already loaded elsewhere on this page (workspace-context.tsx).
export function resolveOwnerOrganizationId(
	target: ThreadTarget,
	teams: Array<{ id: string; organizationId: string }>,
	assets: Array<{ id: string; organizationId: string }>,
): string | null {
	if (target.targetType === 'organization') return target.targetOrganizationId
	if (target.targetType === 'team') {
		return teams.find((team) => team.id === target.targetTeamId)?.organizationId ?? null
	}
	if (target.targetType === 'asset') {
		return assets.find((asset) => asset.id === target.targetAssetId)?.organizationId ?? null
	}
	return null
}

// The two concrete targets a "Message" entry point outside the panel itself
// opens (Équipes panel row/header, the map's asset bubble) — centralized so
// every call site builds the exact same shape rather than repeating the
// `{ targetType: 'asset', targetOrganizationId: null, ... }` literal.
export function assetThreadTarget(assetId: string): ThreadTarget {
	return {
		targetType: 'asset',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId: assetId,
	}
}
export function teamThreadTarget(teamId: string): ThreadTarget {
	return {
		targetType: 'team',
		targetOrganizationId: null,
		targetTeamId: teamId,
		targetAssetId: null,
	}
}

// The write gate, in one place: resolves the target's
// `ownerOrganizationId` isn't this function's job (callers already have it,
// via `resolveOwnerOrganizationId` above or a plain field lookup) — this just
// wraps `canWriteMessage` so the panel, the Équipes panel, and the map bubble
// don't each independently reach into `myMessageIdentity` and reconstruct the
// same call.
export function canWriteThread(
	identity: MessageIdentity | null,
	target: ThreadTarget,
	ownerOrganizationId: string | null,
): boolean {
	if (!identity) return false
	return canWriteMessage({ ...target, ownerOrganizationId }, identity)
}

export function sameThreadTarget(a: ThreadTarget | null, b: ThreadTarget | null): boolean {
	if (!a || !b) return a === b
	return (
		a.targetType === b.targetType &&
		a.targetOrganizationId === b.targetOrganizationId &&
		a.targetTeamId === b.targetTeamId &&
		a.targetAssetId === b.targetAssetId
	)
}

// `createMessageInputSchema`/`messageListInputSchema` want the two unused target
// ids `undefined` (`.optional()`), not `null` — `threads`/`list`'s own output
// schema hands back `null` for "not this kind of target" instead. Every write
// path through this panel converts at this one boundary.
export function toThreadInputFields(target: ThreadTarget) {
	return {
		targetType: target.targetType,
		targetOrganizationId: target.targetOrganizationId ?? undefined,
		targetTeamId: target.targetTeamId ?? undefined,
		targetAssetId: target.targetAssetId ?? undefined,
	}
}

// The PC-vs-field bubble side (the spec: "messages du PC d'un côté,
// réponses des équipages de l'autre") reads straight off the server's own
// `isDescending` (re-derived live from the author's *current*
// Operation Role on every read) rather than being re-derived here from a
// separately loaded `operationMember.list`. The panel used to look up
// `message.authorId` in a client-built `roleByUserId` map — a second source
// of truth that could still be mid-load on the very first render (before
// `members` resolved), while a later realtime-triggered refetch of the same
// `message.list` query saw the fully-loaded map: one bubble misaligned until
// the next unrelated re-render happened to recompute it. `list`'s two shapes
// (a fil's history, and the `mine` merge behind quote lookups) and every
// refetch triggered by `message.created` all carry `isDescending` on the row
// itself, computed identically server-side — so a message hydrated from the
// initial load and one that arrives after a live refetch can never disagree.
export function isFromField(message: { isDescending: boolean }): boolean {
	return !message.isDescending
}

export type MessageLockedReason = 'observer' | 'noAssignment' | 'notWritable'

// The composer's replacement reason when `canWriteMessage` (packages/domain)
// says no. An Observateur (never writes anywhere) and a field
// Membre/Acteur with no active Assignment (App Terrain's own "Rejoignez un
// Moyen pour écrire au PC" case, reachable here too since nothing stops a
// field-role account from opening App PC) each get their own wording; every
// other refused case (an Éditeur in front of "Tous", a Membre viewing a
// fil that isn't their own Moyen's) shares one generic reason rather than
// re-deriving `canWriteMessage`'s own branches here.
export function resolveLockedReason(
	role: OperationRole | null,
	hasActiveAssignment: boolean,
	canWrite: boolean,
): MessageLockedReason | null {
	if (canWrite) return null
	if (role === 'OBSERVER') return 'observer'
	if ((role === 'MEMBER' || role === 'ACTEUR') && !hasActiveAssignment) return 'noAssignment'
	return 'notWritable'
}

// What the panel shows for a message's position, beyond the plain
// "relèvement HH:MM" of a positioned one. A field message with no position is flagged
// (`noPosition`) rather than silently omitted — the rule "le silence est rendu
// lisible plutôt que subi", applied to the history view as well as the composer warning.
// A PC message never carries a position in the first place, so flagging
// every one of those would be noise about an expected absence, not information —
// `none` renders nothing, same as before this ticket.
export type MessagePositionDisplay<CapturedAt> =
	| { kind: 'positioned'; capturedAt: CapturedAt }
	| { kind: 'noPosition' }
	| { kind: 'none' }

export function resolveMessagePositionDisplay<CapturedAt>(
	message: { lat: number | null; lon: number | null; capturedAt: CapturedAt | null },
	fromField: boolean,
): MessagePositionDisplay<CapturedAt> {
	if (message.lat !== null && message.lon !== null && message.capturedAt !== null) {
		return { kind: 'positioned', capturedAt: message.capturedAt }
	}
	return fromField ? { kind: 'noPosition' } : { kind: 'none' }
}

// The composer's textarea key handling: Entrée sends, Maj+Entrée
// inserts a newline. Pulled out as a pure predicate (rather than inlining the
// check in the `onKeyDown` handler) so the Maj+Entrée exception is
// unit-testable without rendering the panel.
export function shouldSendOnKeyDown(key: string, shiftKey: boolean): boolean {
	return key === 'Enter' && !shiftKey
}

// The composer grows with its content up to `maxHeightPx`, then
// scrolls vertically instead of pushing the thread further up. Kept as a pure
// clamp so the cap itself is unit-testable independent of the DOM
// measurement (`scrollHeight`) that feeds it at render time.
export function clampComposerHeightPx(scrollHeightPx: number, maxHeightPx: number): number {
	return Math.min(scrollHeightPx, maxHeightPx)
}

// The one time-of-day format every message timestamp in this panel and the map bubble
// renders with — `message.createdAt`'s sender-time label, and
// `positionCapturedAt`'s "relèvement HH:MM". `language` is the app's (`i18n.language`),
// never the browser's: the Journal, the routing and the solo outing tip format with it
// too, so the whole app writes one clock.
export function formatMessageTime(date: Date | string, language: string): string {
	return new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(new Date(date))
}
