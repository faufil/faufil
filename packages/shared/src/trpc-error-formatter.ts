import { SESSION_REVOKED_ERROR_CODE } from '@faufil/domain'
import type { TRPCDefaultErrorShape, TRPCErrorFormatter } from '@trpc/server'

import { isOnlyAdminCause, withOnlyAdmin } from './only-admin'
import type { Context } from './trpc-context'
import { isTypeInUseCause, withTypeInUse } from './type-in-use'

// A refusal the client has to *render*: « vous êtes le seul Admin de X, Y »
// needs the names. tRPC has no typed error payload without a formatter, so each such cause
// adds its field to `data`; every other error keeps its shape.
export interface LastAdminCause {
	code: 'LAST_ADMIN'
	organizations: { organizationId: string; name: string }[]
}

function isLastAdminCause(cause: unknown): cause is LastAdminCause {
	return (
		typeof cause === 'object' &&
		cause !== null &&
		(cause as { code?: unknown }).code === 'LAST_ADMIN' &&
		Array.isArray((cause as { organizations?: unknown }).organizations)
	)
}

// Same channel as `LastAdminCause` above: a `SESSION_REVOKED`
// payload tells App Terrain/App PC to wipe local state instead of just re-prompting
// login the way an ordinary expired-token `UNAUTHORIZED` does.
export interface SessionRevokedCause {
	code: typeof SESSION_REVOKED_ERROR_CODE
}

function isSessionRevokedCause(cause: unknown): cause is SessionRevokedCause {
	return (
		typeof cause === 'object' &&
		cause !== null &&
		(cause as { code?: unknown }).code === SESSION_REVOKED_ERROR_CODE
	)
}

// The fixed, safe message every INTERNAL_SERVER_ERROR gets on the wire.
// An unexpected exception (a Drizzle/Postgres query failure, most often) reaches
// the formatter with `error.message` set to whatever the underlying error carried
// — for a DB error that's the raw SQL query, table and column names. tRPC only
// masks `error.stack` outside dev (`isDev`, computed from `NODE_ENV` — see
// `trpc.ts`); `message` is untouched and would otherwise reach the client in
// production. Exported so a test can assert on the exact client-visible text.
export const INTERNAL_SERVER_ERROR_MESSAGE = 'Une erreur interne est survenue.'

// Exported (rather than inlined in `trpc.ts`'s `initTRPC…create`) so a unit test
// can call it directly with a fabricated error, without spinning up an HTTP
// transport — `errorFormatter` only ever runs on the HTTP response path
// (resolveResponse.ts), never for an in-process `createCallerFactory` caller,
// so there is no other way to exercise it short of a real request.
export const trpcErrorFormatter: TRPCErrorFormatter<Context, TRPCDefaultErrorShape> = ({
	shape,
	error,
}) => {
	if (isLastAdminCause(error.cause)) {
		return {
			...shape,
			data: {
				...shape.data,
				lastAdminCode: error.cause.code,
				lastAdminOrganizations: error.cause.organizations,
			},
		}
	}
	if (isSessionRevokedCause(error.cause)) {
		return {
			...shape,
			data: { ...shape.data, sessionRevokedCode: error.cause.code },
		}
	}
	if (isTypeInUseCause(error.cause)) return withTypeInUse(shape, error.cause)
	if (isOnlyAdminCause(error.cause)) return withOnlyAdmin(shape, error.cause)
	if (error.code === 'INTERNAL_SERVER_ERROR') {
		// Server-side only — the one place this detail is allowed to survive.
		console.error('tRPC INTERNAL_SERVER_ERROR', { message: error.message, cause: error.cause })
		return { ...shape, message: INTERNAL_SERVER_ERROR_MESSAGE }
	}
	return shape
}
