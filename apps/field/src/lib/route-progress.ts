// Moved to @faufil/domain so App PC (operation-map.tsx) can mask a dispatch
// route's already-travelled portion the same way, instead of a second
// implementation (same precedent as this file's own geo.ts/haversineDistanceMeters).
// Re-exported here so this file's existing call site (route-trace.ts) doesn't need
// to switch its import source.
export { computeRouteProgress } from '@faufil/domain'
export type { RouteProgress } from '@faufil/domain'
