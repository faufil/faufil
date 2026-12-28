import { eq } from 'drizzle-orm'

import { db } from './db'
import { trainingCharacters } from './schema'

// A Personnage, or null.
export async function findTrainingCharacter(userId: string) {
	const [character] = await db
		.select()
		.from(trainingCharacters)
		.where(eq(trainingCharacters.userId, userId))
	return character ?? null
}
