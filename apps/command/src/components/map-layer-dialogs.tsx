// Barrel re-export — see map-layer-dialogs/ for the actual dialogs, split by
// tier (Organization/mapLayerTemplate, Operation/mapLayer), same convention
// as components/type-dialogs.tsx. Kept so no existing `from
// '@/components/map-layer-dialogs'` import needs to change.
//
// CRUD dialogs for Calque de référence —
// a Template→copy pair like Asset/POI/Zone Type: `mapLayerTemplate`
// (Organization tier, Paramètres d'Organisation › Calques) and `mapLayer`
// (Operation tier, Paramètres de l'Opération › Calques). Both are
// Admin-only (requireOrgRole/requireOperationRole ADMIN — narrower than the
// Editor-inclusive Type dialogs, because a calque's URL
// template is server-trusted input the browser fetches directly).
//
// The two tiers share the exact same fields (name/source/URL/attribution/
// opacity) — map-layer-dialogs/shared.tsx holds that shared, tier-agnostic
// field block; each tier keeps its own thin Create/Edit/Delete dialogs (same
// convention as the pre-existing Create-vs-Edit duplication) rather than a
// single dialog branching on scope at runtime.

export * from './map-layer-dialogs/add-layer-dialog'
export * from './map-layer-dialogs/operation-tier'
export * from './map-layer-dialogs/organization-tier'
export * from './map-layer-dialogs/shared'
