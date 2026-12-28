import { z } from 'zod'

// The Operation route's camera position (`lat`/`lon`/`zoom`) is
// carried in the URL so a shared link reopens on the same view. A non-numeric
// value (`lat=abc`, e.g. from a link an email client truncated) used to fail
// `validateSearch` outright, which TanStack Router surfaces as a permanent
// per-route error — the "Réessayer" button reruns the same URL and can never
// succeed. `.catch(undefined)` makes an invalid or out-of-domain value
// (`lat=91`, `zoom=999`) fall back to "no camera in the URL", same as the
// value being absent, instead of breaking the route. The map already treats
// `undefined` as "use the default framing" (operation-detail-page.tsx's
// `initialCenter`).
//
// Its own file, not inline in router.tsx: camera-search-navigate.test.ts
// builds a minimal mirror route tree rather than importing the real router
// (which would drag in every page component) — this lets both share the
// exact same schema instead of duplicating it.
export const cameraSearchSchema = z.object({
	lat: z.number().min(-90).max(90).optional().catch(undefined),
	lon: z.number().min(-180).max(180).optional().catch(undefined),
	zoom: z.number().min(0).max(22).optional().catch(undefined),
})
