import { z } from 'zod'

// Révocation d'appareil. The single cross-cutting constant both
// apps consume: `apps/api` throws it as the tRPC error `cause.code` when a
// presented token matches a session tombstone (see `@faufil/shared`'s
// `session-revocation.ts`), and App Terrain/App PC read it off the error payload
// to distinguish "session expired, reconnect and keep local state" from "session
// revoked, wipe". Exported here, not recreated ad hoc on either side.
export const SESSION_REVOKED_ERROR_CODE = 'SESSION_REVOKED' as const

// /4 — the client-side reader for that same code, once it has
// crossed the wire. `packages/shared/src/trpc.ts`'s `errorFormatter` stamps
// `sessionRevokedCode` onto `TRPCError.shape.data`, which a `TRPCClientError` on either
// app surfaces verbatim as `error.data` — App Terrain/App PC call this to tell that
// apart from an ordinary expired-session `UNAUTHORIZED`, which carries no such field.
//
// Lives here rather than in `@faufil/shared` (where the server-side counterpart,
// `isSessionRevokedCause`, does): that package's single entry point also pulls in
// `provisionOrganization` and the whole router tree, both of which import `@faufil/db` —
// fine for `apps/api`, but a value import (as opposed to `AppRouter`'s *type*) from a client
// bundle would drag a Postgres driver into React Native/the browser. `@faufil/domain` has
// no such dependency, which is exactly why `SESSION_REVOKED_ERROR_CODE` above already
// lives here instead of next to the `TRPCError` that throws it.
export function isSessionRevokedError(error: unknown): boolean {
	if (typeof error !== 'object' || error === null) return false
	const data = (error as { data?: unknown }).data
	if (typeof data !== 'object' || data === null) return false
	return (
		(data as { sessionRevokedCode?: unknown }).sessionRevokedCode === SESSION_REVOKED_ERROR_CODE
	)
}

// A session row as surfaced to the owning User (`session.listMine`) or to an
// Organization Admin looking at one of their members' sessions
// (`session.listForOrganizationMember`) — mirrors the Better Auth `sessions` table
// (`packages/db/src/auth-schema.ts`) rather than re-exporting its Drizzle type
// directly, same precedent as `deviceRegistrationSchema` mirroring
// `device_registration`. `isCurrent` is derived server-side (the token the caller
// is presenting right now), never trusted from the client.
export const sessionSchema = z.object({
	id: z.string(),
	createdAt: z.date(),
	updatedAt: z.date(),
	expiresAt: z.date(),
	ipAddress: z.string().nullable(),
	userAgent: z.string().nullable(),
	userId: z.string(),
	isCurrent: z.boolean(),
})
export type SessionSummary = z.infer<typeof sessionSchema>

export const revokeSessionInputSchema = z.object({
	sessionId: z.string(),
})
export type RevokeSessionInput = z.infer<typeof revokeSessionInputSchema>

export const listOrganizationMemberSessionsInputSchema = z.object({
	organizationId: z.string().uuid(),
	userId: z.string(),
})
export type ListOrganizationMemberSessionsInput = z.infer<
	typeof listOrganizationMemberSessionsInputSchema
>

export const revokeOrganizationMemberSessionInputSchema = z.object({
	organizationId: z.string().uuid(),
	userId: z.string(),
	sessionId: z.string(),
})
export type RevokeOrganizationMemberSessionInput = z.infer<
	typeof revokeOrganizationMemberSessionInputSchema
>
