![logo](https://faufil.org/brand/faufil-logo.svg)
# Faufil



Faufil tracks and coordinates field teams across several organizations. A coordination
post follows every team on a live map, sends them to points of interest, exchanges
messages with them, and keeps an immutable log of the operation. Field members carry a
phone app that reports their position, including in the background and with poor
coverage.

![screen](https://faufil.org/media/coordination/accueil.webp)

It has three parts:

- **Faufil Coordination** (`apps/command`), the web app used by the coordination team.
- **Faufil Terrain** (`apps/field`), the iOS and Android app carried in the field.
- **The API** (`apps/api`), which both apps talk to.

Faufil is free software under the AGPL-3.0-or-later (see [`LICENSE`](LICENSE) and
[`LICENSING.md`](LICENSING.md)). The pages, screenshots and videos of the public
documentation are under CC-BY-SA 4.0 ([`apps/docs/LICENSE.md`](apps/docs/LICENSE.md)).
Faufil is pre-release: expect breaking changes.

**Just want to install the field app?** Go to
[field.faufil.org/install](https://field.faufil.org/install). This repository is for
people who build or run Faufil.

## What works today

- Organizations, Operations, Teams and Assets, with organization roles and operation
  roles, e-mail invitations, a reusable QR join link and a read-only public link.
- Live positions on the map, foreground and background, with a freshness indicator and a
  trail per Asset.
- Points of interest and zones; sending an Asset to a point, with routing that avoids
  forbidden zones (needs a self-hosted openrouteservice, optional).
- Messaging by thread (whole operation, organization, team or Asset), read receipts, and
  an offline queue on the phone.
- An immutable operation log (manual entries and system events), exportable as CSV, XLSX
  or PDF.
- Replay of an operation over time.
- GDPR retention: history is anonymized after a window set by each organization, and
  self-service account deletion.
- Meshtastic trackers, reference map layers, and GeoJSON/KML imports.
- Lone workers: an SOS button, solo outings with check-ins, and alert responders warned
  by push and e-mail when a check-in is missed or the signal is lost.

## What is missing

- **Map tiles** come from public providers (OpenFreeMap and others) by default. A
  self-hosted server can serve its own tiles and relief for one prepared area (the
  optional `tileserver` service); there is no worldwide self-hosted basemap.
- **Push notifications** on a self-hosted instance: Apple (iOS) and Firebase Cloud
  Messaging (Android) need keys that only the managed tier has. The server also sends
  through ntfy/UnifiedPush, but the field app does not receive it yet.
- **Visibility between organizations:** every member of an Operation sees every position,
  including those of the other organizations taking part. An organization cannot yet hide
  its Assets from the others.
- **TAK/CoT bridge:** not built.
- **Alerts without a gesture:** the server can raise a no-movement alert, but the field
  app does not report movement yet. Fall detection is not built.
- **SMS:** no SMS fallback for messages, alerts or positions yet.
- **The field app's location engine** is a proprietary SDK
  (`react-native-background-geolocation`). Release builds need a paid licence key; a
  free fallback provider is not built yet.

## Quick start

Prerequisites: Docker and [Volta](https://volta.sh), which picks up the Node (24) and
pnpm (9) versions pinned in `package.json`. Xcode or Android Studio only for the field app.

```bash
pnpm install
pnpm run setup   # checks Docker and ports, writes missing .env files, starts Postgres/MQTT/maildev, runs migrations
pnpm dev:web     # API on http://localhost:3002, Faufil Coordination on http://localhost:5173
```

Type `pnpm run setup`, not `pnpm setup` (a built-in pnpm command). On first launch Faufil
Coordination opens a wizard that creates the first account: open the link the API prints
in its output (`[setup] … /setup#token=…`), which fills in the setup token. Sign-in e-mails
land in maildev at http://localhost:1080. `pnpm dev` also starts the field app's Metro bundler.

To load a populated demo operation, keep `pnpm dev:web` running and run
`pnpm run setup --demo --email=<admin> --password=<…>` with an account that has a
password. It creates a training operation with zones, points of interest, teams and fake
trackers, then prints its read-only public link.

Routing needs a self-hosted openrouteservice, off by default: copy an OpenStreetMap
extract to `files/operation-area.osm.pbf` in its `navis_ors_data` volume, start it with
`docker compose --profile ors up -d ors`, and uncomment `ORS_BASE_URL` in `apps/api/.env`.

## Installing on a server

The development stack is not hardened (no TLS, anonymous MQTT, default secrets): do not
expose it. To run Faufil on a server, use `./deploy/faufil`. `./deploy/faufil init` writes
`deploy/.env` and generates its secrets, `./deploy/faufil start` builds the images,
migrates the database and starts everything behind HTTPS. Run `./deploy/faufil` alone for
the other commands (update, backup, restore, logs). The
[self-hosting guide](https://docs.faufil.org/auto-hebergement) (French, also in
[English](https://docs.faufil.org/en/auto-hebergement)) goes from installation to a running
instance, then updates and backups.

## Repository layout

| Path | Contents |
|---|---|
| `apps/api` | Hono server, tRPC routers, Better Auth |
| `apps/command` | Faufil Coordination: Vite, React, TanStack Router |
| `apps/field` | Faufil Terrain: React Native |
| `apps/docs` | Public documentation site, Docusaurus |
| `packages/domain` | Pure domain types and logic shared by every app |
| `packages/db` | Postgres/PostGIS/TimescaleDB schema and migrations, Drizzle |
| `packages/shared` | tRPC router implementations and the `AppRouter` type |
| `packages/realtime` | MQTT connection and typed event bus primitives |
| `packages/i18n` | Shared i18next setup, French and English |
| `packages/design-tokens` | Colours and typography, source of truth |
| `deploy/` | Self-hosted install: `./deploy/faufil`, Compose file, backups |
| `universal-link/` | Static site for `field.faufil.org` |
| `infra/` | Kubernetes manifests for the managed tier |

## Documentation

- [`CONTRIBUTING.md`](CONTRIBUTING.md): setup, tooling, conventions, how work lands.
- [`apps/field/README.md`](apps/field/README.md): building the field app.
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), [`SECURITY.md`](SECURITY.md).
- User documentation, in [French](https://docs.faufil.org) and
  [English](https://docs.faufil.org/en/).
- Self-hosting guide: [docs.faufil.org/auto-hebergement](https://docs.faufil.org/auto-hebergement).
