import { z } from 'zod'

// `equipes?asset=<id>&tab=now|trips|history`, `&person=<userId>` for
// one of its crew. As for the camera (camera-search-schema.ts), a malformed value is
// "absent" instead of failing the route: a link cut by an e-mail client still opens Pilotage.
export const ASSET_SHEET_TABS = ['now', 'trips', 'history'] as const
export type AssetSheetTab = (typeof ASSET_SHEET_TABS)[number]

export const assetSheetSearchSchema = z.object({
	asset: z.string().uuid().optional().catch(undefined),
	tab: z.enum(ASSET_SHEET_TABS).optional().catch(undefined),
	person: z.string().min(1).optional().catch(undefined),
	select: z.boolean().optional().catch(undefined), // The phone's selection mode
})
export type AssetSheetSearch = z.infer<typeof assetSheetSearchSchema>
