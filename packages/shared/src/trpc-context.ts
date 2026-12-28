// The tRPC `Context` and its call origins, as types only: `trpc.ts` builds the procedures
// on them and `trpc-error-formatter.ts` types its formatter with them, so neither has to
// import the other for a type. Same rule as `trpc.ts`: no `@faufil/db` here.
import type { ApiKeyPermissions } from '@faufil/domain'
import type { Session, User } from 'better-auth'

// `type`, not `interface` — @hono/trpc-server's `createContext` return type is
// `Record<string, unknown>`, and only object type aliases (not named interfaces) get
// TypeScript's implicit index signature needed for that assignment to typecheck.
export type Context = {
	session: { session: Session; user: User } | null
	// The request's headers, when the transport has them (real HTTP via
	// apps/api's `createContext`). Optional: in-process test callers and any
	// non-HTTP caller build a Context without one. Threaded through so a
	// device-authenticated procedure (`tracker.report`) can read its own secret from
	// a header rather than a session cookie — the same seam the deferred
	// `Authorization: Bearer` field auth (see `trpc.ts`'s header comment) will reuse.
	headers?: Headers
	// Where the call came from, so the Instance Audit Log can tell a
	// human consultation apart from an agent one on nominative data. Optional with a
	// safe non-`mcp` default (see `resolveCallOrigin`), exactly like `headers`:
	// in-process callers and tests build a Context without it, and the audit sink
	// must never mistake an unspecified origin for `mcp`. The real HTTP path
	// (apps/api's `createContext`) sets it; the coming MCP server sets `mcp`.
	origin?: CallOrigin
	// Set by `apps/api/src/context.ts` when `session` is
	// `null` AND the token the request presented matches a session tombstone (a
	// revocation), rather than simply never having existed or having expired
	// naturally. `protectedProcedure` reads this to answer a distinguishable
	// `SESSION_REVOKED` instead of a bare `UNAUTHORIZED`. The session is
	// a local fact only a `401` or explicit logout revokes: conflating
	// "expired" and "revoked" would make the client wipe local state (including the
	// unsent position queue) on every ordinary re-login. This package stays free of
	// `@faufil/db` (see `trpc.ts`'s header comment) — the actual tombstone lookup lives in
	// `session-revocation.ts` and is called only from `apps/api`, never from here.
	sessionRevoked?: boolean
	// Set by `apps/api/src/context.ts` when the call authenticated with an
	// instance API key (`x-api-key`). `session` then carries the key's owner, but the
	// call is NOT that User's session: `protectedProcedure` refuses it outright, and
	// only a procedure built on `protectedOrApiKeyProcedure` can serve it, checking the
	// key's own `permissions` (closed list).
	apiKey?: { id: string; permissions: ApiKeyPermissions }
	// Set when `session` is an Agent's. It acts with its Roles like
	// anyone, except on public procedures and what `refuseAgent` closes. The transport supplies the audit
	// write, so this module stays free of `@faufil/db`.
	agent?: { recordRefusal: (path: string) => Promise<void> }
	// Set by `/v1` only: the Application calling for `session`'s person. The
	// `training` router requires it, so neither app nor an Agent can reach it.
	application?: { clientId: string }
}

// Closed set of call origins. `web`/`field` are both interactive/human
// (App PC / App Terrain); `mcp` is the agent server. The HTTP transport
// can't yet reliably split web from field, and guessing that
// signal is ruled out — one non-`mcp` value suffices for this ticket's need, which is solely to
// mark agent reads apart from human ones. The union keeps `field` reserved for
// when a reliable signal exists. `apiKey` is a machine caller (instance API
// key), neither human nor the MCP agent. `application`: an Application via `/v1`.
export type CallOrigin = 'web' | 'field' | 'mcp' | 'apiKey' | 'application'
