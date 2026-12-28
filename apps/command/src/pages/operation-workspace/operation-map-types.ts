import type { RouterOutputs } from '@/lib/trpc'

// Display name/type are resolved from `assets` at render time (see `assetById` in
// `operation-map.tsx`), not carried on the position row — the live subscription payload
// (the realtime event bus) doesn't include them, unlike `listCurrent`'s join.
export type LivePosition = Omit<
	RouterOutputs['position']['listCurrent'][number],
	'assetName' | 'assetTypeName'
>

export type AssetRow = RouterOutputs['asset']['list'][number]
export type AssetStatusRow = RouterOutputs['assetStatus']['list'][number]
