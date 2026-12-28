import type { ParticipantInput } from './operation-members-filter'
import { participantsOf } from './parametres-overview'

// The user id of the Operation's only human Admin, or null (none, or several).
// An Agent never counts, as on the server.
export function onlyHumanAdmin(members: ParticipantInput[]): string | null {
	const admins = participantsOf(members).filter((m) => m.role === 'ADMIN' && !m.isAgent)
	return admins.length === 1 ? (admins[0]?.userId ?? null) : null
}
