# `@faufil/domain`

Domain types and logic shared by `@faufil/command`, `@faufil/field` and `@faufil/api`: the
single source of truth for the shape of entities in code, and for their names. The
interface speaks French; the code uses the English name defined
here (Moyen is `Asset`, Équipe is `Team`, Tournée is `Tour`). Reuse these names
rather than translating a French term again.

This package deliberately holds only types and **pure** logic (permission resolution,
weighted position, and so on), with no dependency on Hono, React, React Native or tRPC.
That is what makes it testable in isolation and usable everywhere.

`src/` has one module per entity or cross-cutting concern, about fifty today. Rather than
a list that goes stale with every ticket, `ls packages/domain/src` gives the exact set.
The modules that are not entities and that you would not guess from their names:
`membership` (roles and statuses shared by Organization and Operation),
`geo`/`routing`/`geocoding` (geospatial: ORS, avoidance, Photon), `presence` (Freshness
tiers shared by both apps), `supervision-interval` (time window of the
Supervision drill-down), `catalog-ordering` (display order of catalogues),
`trail-sampling`/`route-progress`/`next-maneuver` (map display helpers), `position-sdk`
(SDK → domain normalization), `text-bounds` (limits of free-text fields and of
position/tracker inputs), `icon` (curated lucide-react icon catalogue), `id` (UUID v7
generation) and `server-config-vars` (every server environment variable).
