// An Agent authenticates with its API key and nothing else. Refusing
// the session and the login account at creation covers every Better Auth sign-in path
// (password, magic link, reset link) at once, including ones added later.
// A Personnage never signs in at all, refused the same way.
import { findAgent } from './agents'
import { findTrainingCharacter } from './training-characters'

async function refuseAgent(record: { userId: string }): Promise<false | undefined> {
	if (await findAgent(record.userId)) return false
	return (await findTrainingCharacter(record.userId)) ? false : undefined
}

export const agentAuthHooks = {
	session: { create: { before: refuseAgent } },
	account: { create: { before: refuseAgent } },
}
