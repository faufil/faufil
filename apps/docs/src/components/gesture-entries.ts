// Les repères d'une page par gestes : le sommaire que donne `src/remark/gestures.ts` et ses lignes.

export type Side = 'coordination' | 'terrain'
export type Outline = {
	tabs: { side: Side; groups: { title: string; items: { id: string; title: string }[] }[] }[]
	trouble?: string
}
/** Une ligne des repères : un geste, ou « En cas de problème », sous son groupe. */
export type Entry = { id: string; title: string; group: string }

/** Les lignes rangées sous leur groupe, dans l'ordre. Un groupe sans titre n'a pas d'intertitre. */
export function byGroup(entries: Entry[]): { title: string; entries: Entry[] }[] {
	const out: { title: string; entries: Entry[] }[] = []
	for (const entry of entries) {
		const last = out.at(-1)
		if (last && last.title === entry.group) last.entries.push(entry)
		else out.push({ title: entry.group, entries: [entry] })
	}
	return out
}
