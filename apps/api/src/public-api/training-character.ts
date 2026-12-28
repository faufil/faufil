// A Personnage acts through the usual procedures, called with its own
// account, as a crew member's phone would. Same checks, same Journal, same Alerts. The
// call keeps the origin `application`.
import { db, eq, users } from '@faufil/db'
import { appRouter, createCallerFactory } from '@faufil/shared'
import { TRPCError } from '@trpc/server'

import { applicationContext } from './application-context'
import type { InternalCaller, PublicApiCaller } from './trpc'

const createInternalCaller = createCallerFactory(appRouter)

// `internal` is the person's caller: it checks that the Operation is theirs, from this
// Application, still open, and that `characterId` is one of its Personnages.
export async function characterCaller(
	application: PublicApiCaller,
	internal: InternalCaller,
	operationId: string,
	characterId: string,
): Promise<InternalCaller> {
	await internal.training.requireCharacter({ operationId, userId: characterId })
	const [user] = await db.select().from(users).where(eq(users.id, characterId))
	if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such character.' })
	return createInternalCaller(applicationContext(user, application.clientId))
}
