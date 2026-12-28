import { NO_ACTIVE_ASSIGNMENT_MESSAGE } from '@faufil/domain'

// « Partir en solo » is offered when the Operation allows Sorties en solo, and not
// once the server answered that this crew member holds no Moyen (it refuses the start then).
export function soloStartOffered(
	operation: { soloOutingEnabled: boolean; status: string } | null | undefined,
	noAsset: boolean,
): boolean {
	return operation?.soloOutingEnabled === true && operation.status === 'ACTIVE' && !noAsset
}

// Why « Partir en solo » failed, so the form says the real reason:
// - `unreachable`: the server did not answer (no network, timeout, or a 5xx on the way);
// - `no-asset`: it refused because this crew member holds no Moyen;
// - `refused`: it refused for another reason.
export type SoloStartFailure = 'unreachable' | 'no-asset' | 'refused'

interface TrpcLikeError {
	message?: unknown
	data?: { httpStatus?: number; code?: string } | null
}

export function classifySoloStartFailure(error: unknown): SoloStartFailure {
	const candidate = (error ?? {}) as TrpcLikeError
	const status = candidate.data?.httpStatus
	if (status === undefined || status >= 500) return 'unreachable'
	if (candidate.data?.code === 'FORBIDDEN' && candidate.message === NO_ACTIVE_ASSIGNMENT_MESSAGE) {
		return 'no-asset'
	}
	return 'refused'
}

const KEYS: Record<SoloStartFailure, string> = {
	unreachable: 'field.soloOuting.startFailed',
	'no-asset': 'field.soloOuting.startNoAsset',
	refused: 'field.soloOuting.startRefused',
}

export function soloStartFailureKey(failure: SoloStartFailure): string {
	return KEYS[failure]
}
