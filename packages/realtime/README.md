# `@faufil/realtime`

**Two generic primitives, not a service.** Importing this package starts no MQTT
ingestion: you call these functions yourself. The real wiring is described below.

- `connectMqtt()`: connection to the MQTT broker (`mqtt` client; self-hosted
  Mosquitto/EMQX), URL from `MQTT_URL` (default
  `mqtt://localhost:1883`, see `docker-compose.yml`).
- `createEventBus()`: a typed event bus on top of `node:events`, whose `iterate()` returns
  an async iterator a tRPC subscription can consume
  (`for await (const event of bus.iterate(...))`).

## Where the real wiring lives

The original intent was to separate "how an event arrives" (MQTT today) from "how tRPC
exposes it" (`httpSubscriptionLink` in both apps, no `wsLink`), with this package
as the only access point to MQTT.

The first real use (the position pipeline) partly broke that: every position message triggers a
recompute (accuracy-weighted average, a database round trip) before any notification, so
it needs `@faufil/db`, a dependency this package deliberately refuses. The full logic
(connection, subscription, recompute, the real event bus) therefore lives in
**`packages/shared/src/realtime.ts`**, which uses the two functions above. The tRPC routers
(`packages/shared/src/routers/*.ts`) import only the event bus, never MQTT; but "only this
package touches MQTT" is no longer true.

## No resynchronization after a disconnect

`createEventBus()` is in memory and keeps nothing. SSE gives the client the resume protocol
(`Last-Event-ID`), but server-side replay of missed events, from the persisted History
rather than the event bus, is not built: the client re-fetches its current state on
reconnect.
