import { agents, db, eq, trainingCharacters, users } from '@faufil/db'
import { TRPCError } from '@trpc/server'

// An Agent is never invited. An invitation would let someone complete it
// as a "shell account" (giving the Agent a password and a new name), or bring it into an
// Organization without its Admin. `organizationAgent.add` is the only door.
// Nor is a Personnage, which lives in its one training Operation.
export async function rejectAgentInvitee(email: string): Promise<void> {
	const [account] = await db
		.select({ agent: agents.userId, character: trainingCharacters.userId })
		.from(users)
		.leftJoin(agents, eq(agents.userId, users.id))
		.leftJoin(trainingCharacters, eq(trainingCharacters.userId, users.id))
		.where(eq(users.email, email))
	if (account?.agent) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'An Agent cannot be invited' })
	}
	if (account?.character) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'A training character cannot be invited' })
	}
}
