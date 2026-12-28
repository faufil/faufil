import { eq } from 'drizzle-orm'

import { db } from './db'
import { agents } from './schema'

export async function findAgent(userId: string) {
	const [agent] = await db.select().from(agents).where(eq(agents.userId, userId))
	return agent ?? null
}
