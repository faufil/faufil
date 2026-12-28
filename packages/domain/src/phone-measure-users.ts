// `PHONE_MEASURES_USERS` : vide (personne), une liste d'identifiants
// séparés par des virgules, ou `*` (tout le monde).

export function parsePhoneMeasuresUsers(raw: string): '*' | string[] {
	const ids = raw
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean)
	return ids.includes('*') ? '*' : ids
}

/** Qui est mesuré, d'après `PHONE_MEASURES_USERS`. */
export function isPhoneMeasured(users: '*' | readonly string[], userId: string): boolean {
	return users === '*' || users.includes(userId)
}
