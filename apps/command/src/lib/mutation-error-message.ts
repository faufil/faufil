import type { TFunction } from 'i18next'

import { readOnlyAdminScope } from '@/lib/only-admin-error'
import { getTrpcErrorCode, resolveErrorToastKey } from '@/lib/query-error-handling'

type TypeKind = 'poi' | 'zone' | 'asset'

type TypeInUse = { kind: TypeKind; count: number }

// The server's `data.typeInUse` (trpc-error-formatter.ts): what uses the type, how many.
function readTypeInUse(error: unknown): TypeInUse | null {
	const value = (error as { data?: { typeInUse?: unknown } } | null)?.data?.typeInUse
	if (typeof value !== 'object' || value === null) return null
	const { kind, count } = value as { kind?: unknown; count?: unknown }
	if ((kind === 'poi' || kind === 'zone' || kind === 'asset') && typeof count === 'number') {
		return { kind, count }
	}
	return null
}

// A failed mutation in words: a refusal the server explains, otherwise the shared key.
export function mutationErrorMessage(error: unknown, t: TFunction): string {
	const typeInUse = readTypeInUse(error)
	if (typeInUse) return t(`common.typeInUse.${typeInUse.kind}`, { count: typeInUse.count })
	const onlyAdmin = readOnlyAdminScope(error)
	if (onlyAdmin) return t(`common.onlyAdmin.${onlyAdmin}`)
	if (error instanceof Error && error.message === 'TAG_TAKEN') return t('organizations.tagTaken')
	return t(resolveErrorToastKey(getTrpcErrorCode(error), 'common.mutationError', error))
}
