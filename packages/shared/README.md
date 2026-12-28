# `@faufil/shared`

tRPC routers and types shared by the backend and both clients.

- `apps/api` (Hono) imports `appRouter` (the real implementation) and mounts it
  with `@hono/trpc-server` for ordinary HTTP procedures (query/mutation).
- **Subscriptions** (positions, alerts, statuses: the real-time stream) go through
  `httpSubscriptionLink` (SSE), not `wsLink` or a separate WebSocket channel.
  They consume `realtimeEventBus` (`src/realtime-events.ts`, built with `createEventBus()`
  from `@faufil/realtime`), fed by MQTT for positions and in memory by mutations,
  never MQTT directly. **Both** apps use this transport: Faufil Terrain has no native MQTT
  client.
- `apps/command` and `apps/field` import **only** the `AppRouter` type, never `appRouter`
  itself, to build their typed client (`createTRPCClient<AppRouter>()` +
  `createTRPCContext<AppRouter>()` from `@trpc/tanstack-react-query`,
  `httpSubscriptionLink` for subscriptions). No server code ends up in client bundles, and
  the TypeScript compiler keeps both ends of the contract in sync, with no separate schema
  to maintain by hand (OpenAPI, GraphQL SDL…).

Depends on `@faufil/domain` for the domain types used in procedure inputs and outputs, never
the reverse: `@faufil/domain` must stay usable without tRPC.

`appRouter` (`src/router.ts`) declares one sub-router per entity. The list is deliberately
**not** copied here, since it grows with every ticket; read `src/router.ts`, which fits on
one screen.

**Resynchronization after a disconnect**: SSE gives the client-side resume
(`Last-Event-ID`); server-side replay of missed events is not built yet, see
`packages/realtime/README.md`.
