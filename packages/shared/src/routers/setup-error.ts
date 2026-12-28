import { TRPCError } from '@trpc/server'

// Better Auth's refusals reach the wire as masked INTERNAL_SERVER_ERRORs. The
// `/setup` screen has to tell these two apart, under the same codes as
// `/org-invite`.
const CONFLICTS: Record<string, 'EMAIL_TAKEN' | 'TAG_TAKEN'> = {
	USER_ALREADY_EXISTS: 'EMAIL_TAKEN',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'EMAIL_TAKEN',
	ORGANIZATION_ALREADY_EXISTS: 'TAG_TAKEN',
	ORGANIZATION_SLUG_ALREADY_TAKEN: 'TAG_TAKEN',
}

export function toSetupError(error: unknown): unknown {
	const code = (error as { body?: { code?: string } } | null)?.body?.code
	const conflict = code ? CONFLICTS[code] : undefined
	return conflict ? new TRPCError({ code: 'CONFLICT', message: conflict, cause: error }) : error
}
