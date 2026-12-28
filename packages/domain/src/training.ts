import { z } from 'zod'

import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'

// Training Operations an Application creates through `/v1`.

// A training Operation holds at most this many Personnages.
export const TRAINING_CHARACTERS_MAX = 20

// A Personnage's address: RFC 2606 `.invalid`, so nothing can ever be delivered to it.
export function trainingCharacterEmail(userId: string): string {
	return `character-${userId}@training.faufil.invalid`
}

export const trainingOrganizationSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	tag: z.string(),
})

export const startTrainingOperationInputSchema = z.object({
	organizationId: z.string().uuid(),
})

export const trainingOperationIdInputSchema = z.object({ operationId: z.string().uuid() })

export const addTrainingCharacterInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().trim().min(1).max(MAX_SHORT_TEXT_LENGTH),
})
