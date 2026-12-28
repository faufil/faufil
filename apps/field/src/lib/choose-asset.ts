import type { OperationRole } from '@faufil/domain'

import { classifySendFailure } from './poi-outbox-drain'

// What a person without a Moyen is offered, on the Map, in « Moi » and in
// Messages. « Changement de moyen en libre-service » also covers the first Moyen:
// on, they choose one; off, they ask the Coordination. An Observateur never holds
// a Moyen, so they only read that they have none.
export type NoAssetPrompt = 'choose' | 'askCoordo' | 'none'

export function resolveNoAssetPrompt(input: {
	role: OperationRole | null | undefined
	selfServiceAssetChangeEnabled: boolean | undefined
}): NoAssetPrompt {
	if (!input.role || input.role === 'OBSERVER') return 'none'
	return input.selfServiceAssetChangeEnabled === true ? 'choose' : 'askCoordo'
}

// The people already on a Moyen, as the list shows them: two names at most, then « +N ».
export function crewSummary(names: string[]): string | null {
	if (names.length === 0) return null
	const shown = names.slice(0, 2).join(', ')
	return names.length > 2 ? `${shown} +${names.length - 2}` : shown
}

// Why joining a Moyen failed. `unavailable`: the server refused the Moyen itself
// (taken out of service, made unavailable or moved since the list was read), so the
// sheet offers to choose another one. Only that refusal counts: the setting turned off
// or a Moyen already held is a plain `failed`. A request that never landed is `offline`.
export type JoinFailure = 'offline' | 'unavailable' | 'failed'

// The server's text for that refusal (ASSET_NOT_AVAILABLE, packages/shared).
const ASSET_NOT_AVAILABLE = 'Asset is not available'

export function classifyJoinFailure(error: unknown): JoinFailure {
	if (classifySendFailure(error).kind === 'retry') return 'offline'
	const refusal = error as { message?: string; data?: { code?: string } } | null
	return refusal?.data?.code === 'BAD_REQUEST' && refusal.message === ASSET_NOT_AVAILABLE
		? 'unavailable'
		: 'failed'
}

// The list itself failed to load: no network, or anything else.
export function classifyListFailure(error: unknown): 'offline' | 'failed' {
	return classifyJoinFailure(error) === 'offline' ? 'offline' : 'failed'
}
