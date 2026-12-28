import type { MessageTargetType } from '@faufil/domain'

// The tabbed screen replaces the per-card audience pill with the open
// tab itself (Coordinateur/Mon équipe/Tous *is* the audience now), except for the one
// case that still disagrees with its tab: an `organization` message folded into
// "Tous" whose real audience is narrower than "toute l'Opération". That is the only
// case this still resolves — `all`/`team`/`asset` are gone, the tab already says them.
//
// `organizationName` comes from `message.threads` (the reader's own Organization fil,
// when the Operation is multi-Organization — the only one `canReadMessage` ever lets a
// field reader see), with a generic fallback for the brief window before that query
// has resolved, same precedent as the retired `team` case used to have.
export function resolveMessageTargetLabel(
	message: { targetType: MessageTargetType },
	context: { organizationName: string | null },
): string | null {
	if (message.targetType !== 'organization') return null
	return context.organizationName
}
