# API (`@faufil/api`)

**Hono** backend: native Better Auth support (no separate adapter, Hono uses standard
Request/Response) and the official tRPC adapter (`@hono/trpc-server`). No WebSocket:
real-time goes through `httpSubscriptionLink` (SSE) on the same `/trpc/*` mount
as queries and mutations.

## What is mounted

`/health`, Better Auth (`/api/auth/*`) and the tRPC router (`/trpc/*`, `@faufil/shared`'s
`appRouter`; see `packages/shared/src/router.ts` for the current list of sub-routers), plus
six plain Hono routes that deliberately cannot be tRPC procedures:

- `/api/uploads`: local file storage.
- `/api/v1/position`: REST ingestion for the location SDK's native HTTP service.
  The SDK posts its own JSON from native code and does not speak tRPC.
  This is **the** position path of Faufil Terrain today; it converges on the same
  `insertAndPublishPositions` as the `position.report` mutation. Read the header of
  `src/position-sync.ts` before touching it: its three transport rules (body under a root
  property, HTTP status driving the device's queue, verdict in the response body) are
  counter-intuitive and come from a first version that stored no position at all.
- `/api/waitlist`: public, unauthenticated sign-up from the landing page (the separate
  `navis-website` repository).
- `/api/join-account`: account creation reserved to the holder of a valid Operation Join
  Link; the other self-service path is `/api/org-invite`. General
  sign-up is closed at the Hono level (`POST /api/auth/sign-up/email` answers 403) and the
  magic link never creates an account (`magicLink({ disableSignUp: true })`).
- `/api/org-invite`: claims an Organization provisioning invitation, creating the account
  and the Organization.
- `/api/operation-public-link`: pre-authentication exchange of an Operation's public link
  for a session.

The session is resolved from an httpOnly cookie (Faufil Coordination) **and** from an
`Authorization: Bearer` header (Faufil Terrain, Better Auth's `bearer()` plugin, see
`apps/field/README.md`). CORS and Better Auth's `trustedOrigins` allow `FAUFIL_WEB_ORIGIN`
(default `http://localhost:5173`, the `apps/command` dev server).

## Versioning

The `"version"` field of this `package.json` deliberately stays at `"0.0.0"`: it is **not**
how a deployed build is identified. That is `GIT_SHA`/`BUILT_AT`, computed once per
build by the deployment pipeline, injected as environment variables and exposed by `/health`
(`sha`/`builtAt`). `apps/command` shares the same identifier (same run, same commit) through
an equivalent Docker build arg, see `apps/command/README.md`. Do not bump `"version"` to
identify a deployment: it is not used.

## Real-time transport

tRPC subscriptions carry the whole real-time stream of both apps through
`httpSubscriptionLink` (SSE). Channels are generic, not one subscription per domain:
`realtime.subscribe` for Faufil Coordination (Position was the first domain)
and `realtime.subscribeField` for Faufil Terrain (one subscription instead of one per
screen). The event types are listed in
`packages/shared/src/realtime-events.ts` (Assets, Teams, POIs, Zones, dispatches, Messages,
Journal).

SSE gives the client the resume protocol (`Last-Event-ID`, sent back on reconnect) but
**not** the server side: replaying missed events from that id, against the persisted
History rather than the in-memory event bus (`createEventBus` from
`packages/realtime/src/event-bus.ts`, instantiated in
`packages/shared/src/realtime-events.ts`, which keeps nothing), is not built. Faufil Coordination
re-fetches its current state on reconnect.

**Faufil Terrain** has no native MQTT client. It reads the same SSE channel as Faufil Coordination
(`realtime.subscribeField`); MQTT stays internal to the server and no client (browser or
phone) ever touches it. Its positions go through `/api/v1/position` above,
without the app's JavaScript running.

## Real-time events (MQTT → subscriptions)

The position pipeline: `position.report` writes the raw position, then publishes
on MQTT internally. `packages/shared/src/realtime.ts` (not `packages/realtime` itself, see
its README for why) owns the real MQTT connection, subscribes, recomputes the
accuracy-weighted position of the Asset, and republishes on an in-memory event bus that the
tRPC subscription consumes. Subscription procedures import only that event bus, never MQTT.

```bash
pnpm --filter @faufil/api dev

# Simulates Faufil Terrain to exercise the pipeline without a phone or simulator. The user
# must already have an active Assignment on the given Operation:
pnpm --filter @faufil/api simulate:position -- --email=... --password=... --operationId=...
```
