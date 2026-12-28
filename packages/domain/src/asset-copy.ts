// « Reprendre des moyens » : copier des Moyens d'une Opération précédente.
// C'est une copie, aucun lien n'est gardé avec l'original.

import { z } from 'zod'

import { assetTypeProfileSchema } from './asset-type'
import { iconNameSchema } from './icon'

export const ASSET_COPY_MAX = 200

// Deux noms se valent sans tenir compte des majuscules, des accents ni des espaces
// autour : « Équipe Nord » et « equipe nord » désignent la même Équipe.
export function assetCopyNameKey(name: string): string {
	return name
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.trim()
		.toLocaleLowerCase('fr')
}

const scopeInput = {
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
}

export const assetCopySourcesInputSchema = z.object(scopeInput)

export const assetCopySourceSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	date: z.date(),
	assetCount: z.number().int(),
})
export type AssetCopySource = z.infer<typeof assetCopySourceSchema>

export const assetCopyPreviewInputSchema = z.object({
	...scopeInput,
	sourceOperationId: z.string().uuid(),
})

export const assetCopyPreviewSchema = z.object({
	teams: z.array(z.object({ id: z.string().uuid(), name: z.string() })),
	assets: z.array(
		z.object({
			id: z.string().uuid(),
			name: z.string(),
			teamId: z.string().uuid().nullable(),
			typeName: z.string(),
			typeIcon: iconNameSchema,
			typeProfile: assetTypeProfileSchema,
			alreadyPresent: z.boolean(),
		}),
	),
})
export type AssetCopyPreview = z.infer<typeof assetCopyPreviewSchema>

export const assetCopyInputSchema = z.object({
	...scopeInput,
	sourceOperationId: z.string().uuid(),
	assetIds: z.array(z.string().uuid()).min(1).max(ASSET_COPY_MAX),
})
export type AssetCopyInput = z.infer<typeof assetCopyInputSchema>

export const assetCopyResultSchema = z.object({ copied: z.number().int() })
