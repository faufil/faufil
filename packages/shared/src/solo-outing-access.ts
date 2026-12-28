import { db, eq, soloOutings } from '@faufil/db'
import type { SoloOuting } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

export async function requireOuting(id: string): Promise<SoloOuting> {
	const [row] = await db.select().from(soloOutings).where(eq(soloOutings.id, id))
	if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
	return row
}

// The crew member's own Sortie: Check-in and announced absence of network belong to the
// person wearing the phone, nobody else.
export async function requireOwnOuting(id: string, userId: string): Promise<SoloOuting> {
	const outing = await requireOuting(id)
	if (outing.userId !== userId) throw new TRPCError({ code: 'FORBIDDEN' })
	return outing
}
