// A Type (or Template) named like another of the same catalog gets a warning
// under its name, never a refusal: two "Secteur" are allowed, just rarely meant.
export function isNameTaken(
	name: string | undefined,
	rows: readonly { id: string; name: string }[] | undefined,
	ownId?: string,
): boolean {
	const wanted = name?.trim().toLocaleLowerCase()
	if (!wanted || !rows) return false
	return rows.some((row) => row.id !== ownId && row.name.trim().toLocaleLowerCase() === wanted)
}
