// The retention sweep's part for the names left in the text of `system`
// Journal entries (« Nom: message », « Nom → Moyen », « Nom retiré de… », an e-mail).
// Every name and e-mail of a person linked to the Operation becomes « Nom retiré ».
import { and, eq, logEntries } from '@faufil/db'

import type { Transaction } from './history-retention-people'

export const NAME_REMOVED = 'Nom retiré'

// A letter, a mark or a digit on either side means the name is part of a longer word.
const WORD = '[\\p{L}\\p{M}\\p{N}_]'

function escapeRegExp(name: string): string {
	return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function longestFirst(names: string[]): string[] {
	return [...new Set(names.filter((name) => name.length > 0))].sort((a, b) => b.length - a.length)
}

// Whole words only, in one pass, longest first: « Jean » never touches « Jeanne », and an
// e-mail is replaced before the name it contains.
export function replaceWholeNames(text: string, names: string[], replacement: string): string {
	const searched = longestFirst(names)
	if (searched.length === 0) return text
	const pattern = new RegExp(
		`(?<!${WORD})(?:${searched.map(escapeRegExp).join('|')})(?!${WORD})`,
		'gu',
	)
	return text.replace(pattern, replacement)
}

interface EntryText {
	content: string
	targetLabel: string | null
	targetType: string | null
}

// A Message entry reads « Auteur: texte »: only the author goes, the text written stays.
// Null when the entry has nothing to change.
export function removeNamesFromEntry(
	entry: EntryText,
	names: string[],
): { content: string; targetLabel: string | null } | null {
	let content = entry.content
	let targetLabel = entry.targetLabel
	if (entry.targetType === 'message') {
		const author = longestFirst(names).find((name) => content.startsWith(`${name}:`))
		if (author !== undefined) content = NAME_REMOVED + content.slice(author.length)
	} else {
		content = replaceWholeNames(content, names, NAME_REMOVED)
		if (targetLabel !== null) targetLabel = replaceWholeNames(targetLabel, names, NAME_REMOVED)
	}
	if (content === entry.content && targetLabel === entry.targetLabel) return null
	return { content, targetLabel }
}

// Runs after the temporary Moyens are renamed (`renameOperationTemporaryAssets`), so their
// entries already carry « Moyen temporaire N ». `manual` entries are left as written.
export async function removeNamesFromJournal(
	tx: Transaction,
	operationId: string,
	names: string[],
): Promise<void> {
	if (names.length === 0) return
	const entries = await tx
		.select({
			id: logEntries.id,
			content: logEntries.content,
			targetLabel: logEntries.targetLabel,
			targetType: logEntries.targetType,
		})
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.kind, 'system')))
	for (const entry of entries) {
		const changed = removeNamesFromEntry(entry, names)
		if (changed) await tx.update(logEntries).set(changed).where(eq(logEntries.id, entry.id))
	}
}
