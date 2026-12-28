import {
	ORGANIZATION_BLOCKED,
	ORGANIZATION_DELETION_BLOCKED_BY_SAFETY,
	TRIAL_INVITATION_LIMIT_MESSAGE,
	TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE,
	TRIAL_PARTICIPANT_LIMIT_MESSAGE,
} from '@faufil/domain'
import { TRPCClientError } from '@trpc/client'

// Pulled out of main.tsx's MutationCache/QueryCache onError handlers so the
// tRPC-error-code extraction is unit-testable without spinning up a QueryClient.
// Narrowed to the codes this app actually branches on — a typo in a call site's
// comparison (e.g. `'FORBIDEN'`) becomes a type error instead of a silent no-op.
export type KnownTrpcErrorCode = 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND'

const KNOWN_CODES: readonly KnownTrpcErrorCode[] = ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND']

export function getTrpcErrorCode(error: unknown): KnownTrpcErrorCode | undefined {
	if (!(error instanceof TRPCClientError)) return undefined
	const code = error.data?.code as string | undefined
	return KNOWN_CODES.find((known) => known === code)
}

// Server refusals whose own copy beats "no rights" (trial Operation full, one trial
// Operation at a time, trial invitation emails) or the generic fallback.
const MESSAGE_KEYS = new Map<string, string>([
	[ORGANIZATION_DELETION_BLOCKED_BY_SAFETY, 'organizations.danger.safetyFollowUp'],
	[TRIAL_PARTICIPANT_LIMIT_MESSAGE, 'common.trialParticipantLimit'],
	[TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE, 'common.trialOneOperationAtATime'],
	[TRIAL_INVITATION_LIMIT_MESSAGE, 'common.trialInvitationLimit'],
	[ORGANIZATION_BLOCKED, 'common.organizationBlocked'],
])

// main.tsx's MutationCache and QueryCache `onError` both toast the same shape:
// FORBIDDEN gets its own copy, everything else falls back to a caller-chosen key.
export function resolveErrorToastKey(
	code: KnownTrpcErrorCode | undefined,
	fallbackKey: string,
	error?: unknown,
): string {
	const byMessage = error instanceof Error ? MESSAGE_KEYS.get(error.message) : undefined
	if (byMessage) return byMessage
	return code === 'FORBIDDEN' ? 'common.insufficientRole' : fallbackKey
}

// A handful of mutations are deliberately silent/best-effort (e.g.
// `operation.enterWorkspace`, failure isolation): a FORBIDDEN there is
// an *expected* outcome, not a failure worth main.tsx's global fallback toast.
// `meta: { suppressErrorToast: true }` on the mutation's own `mutationOptions`
// is how it opts out, instead of every such call site growing its own
// `onError` no-op just to swallow the cache-level toast.
export function shouldSuppressErrorToast(meta: Record<string, unknown> | undefined): boolean {
	return meta?.suppressErrorToast === true
}
