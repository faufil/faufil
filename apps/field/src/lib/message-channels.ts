import type { MessageTargetType } from '@faufil/domain'

// The three fixed field channels, and everything about them that is a
// plain function of (Assignment, message) rather than a rendering decision: which
// tabs exist, which messages/threads belong to which tab, and what target a compose
// in that tab writes with. Kept independent of React/i18n so MessagesScreen only
// wires data through it.

export type ChannelKind = 'asset' | 'team' | 'operation'

export interface ChannelAssignment {
	assetId: string
	teamId: string | null
}

// Coordinateur / Mon équipe / Tous, in display order — "Mon équipe" only exists when
// the reader's own Moyen carries a Team, and both disappear without an active
// Assignment (only "Tous" is ever shown then).
export function availableChannels(assignment: ChannelAssignment | null): ChannelKind[] {
	if (!assignment) return ['operation']
	return assignment.teamId ? ['asset', 'team', 'operation'] : ['asset', 'operation']
}

interface ChannelTargetable {
	targetType: MessageTargetType
	targetTeamId: string | null
	targetAssetId: string | null
}

// A message's channel — `organization` folds into "Tous", and a
// team/asset message only ever belongs to the reader's own (which is all
// `message.list({ kind: 'mine' })` can ever return per `canReadMessage` anyway; the
// exact-match here is what makes that invariant explicit rather than assumed).
export function messageChannel(
	message: ChannelTargetable,
	assignment: ChannelAssignment | null,
): ChannelKind | null {
	switch (message.targetType) {
		case 'operation':
		case 'organization':
			return 'operation'
		case 'asset':
			return assignment && message.targetAssetId === assignment.assetId ? 'asset' : null
		case 'team':
			return assignment && message.targetTeamId === assignment.teamId ? 'team' : null
	}
}

// The write target for a compose in the given channel (the open tab
// is the target, unconditionally; "Répondre" never widens it).
export type ChannelWriteTarget =
	| { targetType: 'asset'; targetAssetId: string }
	| { targetType: 'team'; targetTeamId: string }
	| { targetType: 'operation' }

export function channelWriteTarget(
	channel: ChannelKind,
	assignment: ChannelAssignment,
): ChannelWriteTarget {
	if (channel === 'asset') return { targetType: 'asset', targetAssetId: assignment.assetId }
	if (channel === 'team') return { targetType: 'team', targetTeamId: assignment.teamId as string }
	return { targetType: 'operation' }
}

interface ChannelThread extends ChannelTargetable {
	unreadCount: number
}

// The unread dot's count for one tab ("un point sur l'onglet"): summed
// across every `message.threads` row that folds into this channel, so an unread
// `organization` message still lights up "Tous".
export function channelUnreadCount(
	channel: ChannelKind,
	threads: ReadonlyArray<ChannelThread>,
	assignment: ChannelAssignment | null,
): number {
	return threads
		.filter((thread) => messageChannel(thread, assignment) === channel)
		.reduce((sum, thread) => sum + thread.unreadCount, 0)
}

// The reader's own Organization fil name, when `message.threads` carries one (only in
// a multi-Organization Operation) — the source for the "Secours du Val"
// pill on an `organization` message (see message-target-label.ts).
export function organizationThreadLabel(
	threads: ReadonlyArray<{ targetType: MessageTargetType; label: string }>,
): string | null {
	return threads.find((thread) => thread.targetType === 'organization')?.label ?? null
}
