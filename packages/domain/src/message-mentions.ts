import type { MessageMention } from './message-location'

// `@` mentions of Moyens in the composer. Pure, no React. The name stays in clear in the text;
// each mention says where it is (start and length, in the text's own UTF-16 units, as the
// server counts them), so every edit of the text has to move or drop them.

export interface MentionCandidate {
	id: string
	name: string
	teamName: string | null
}

export interface MentionTrigger {
	start: number // Where the `@` is
	query: string // What follows it, up to the caret
}

// A name has a few words at most: past this, the `@` was not a mention.
const MAX_QUERY_LENGTH = 40
export const MAX_MENTION_MATCHES = 8

// The `@` the caret is completing: at the start of the text or after a space, so an e-mail
// address opens nothing. The query may hold spaces, not a line break nor another `@`. The `@`
// of a Moyen already chosen opens nothing either, so Entrée after it sends instead of choosing.
export function mentionTrigger(
	text: string,
	caret: number,
	mentions: readonly MessageMention[] = [],
): MentionTrigger | null {
	const start = text.lastIndexOf('@', caret - 1)
	if (start < 0 || caret - start - 1 > MAX_QUERY_LENGTH) return null
	if (mentions.some((m) => start >= m.start && start < m.start + m.length)) return null
	if (start > 0 && !/\s/.test(text[start - 1] ?? '')) return null
	const query = text.slice(start + 1, caret)
	if (query.includes('\n')) return null
	return { start, query }
}

function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// Where each word of a folded name starts.
function wordStarts(name: string): number[] {
	const starts: number[] = []
	for (let index = 0; index < name.length; index++) {
		if (index === 0 || /[\s\-'’]/.test(name[index - 1] ?? '')) starts.push(index)
	}
	return starts
}

// The Moyens whose name, from the start of one of its words, begins with the query.
export function mentionMatches<T extends MentionCandidate>(
	candidates: readonly T[],
	query: string,
	locale: string,
): T[] {
	const needle = fold(query)
	return candidates
		.filter((candidate) => {
			const name = fold(candidate.name)
			return wordStarts(name).some((index) => name.startsWith(needle, index))
		})
		.sort((a, b) => a.name.localeCompare(b.name, locale))
		.slice(0, MAX_MENTION_MATCHES)
}

// « Annuler » writes the sent text, a line break, then what was typed since.
export function restoredMentions(
	current: { text: string; mentions: readonly MessageMention[] },
	sent: { text: string; mentions?: readonly MessageMention[] },
): MessageMention[] {
	const later = current.text ? shiftMentions(current.mentions, sent.text.length + 1) : []
	return [...(sent.mentions ?? []), ...later]
}

export function shiftMentions(mentions: readonly MessageMention[], by: number): MessageMention[] {
	return mentions.map((mention) => ({ ...mention, start: mention.start + by }))
}

// The text between `from` and `to` in `text` became `inserted`: the mentions before it stay,
// those after it move, and one it touches is dropped (its name is ordinary text again).
function replaceRange(
	mentions: readonly MessageMention[],
	from: number,
	to: number,
	insertedLength: number,
): MessageMention[] {
	const delta = insertedLength - (to - from)
	const kept: MessageMention[] = []
	for (const mention of mentions) {
		const end = mention.start + mention.length
		if (end <= from) kept.push(mention)
		else if (mention.start >= to && (from < to || mention.start >= from)) {
			kept.push({ ...mention, start: mention.start + delta })
		}
	}
	return kept
}

// The mentions of `prev` as they stand in `next`. The changed part is what the two texts do
// not share at either end; the caret, when known, says where an insertion ended, so an `@`
// typed just before a mention moves it instead of breaking it.
export function followTextEdit(
	prev: string,
	next: string,
	mentions: readonly MessageMention[],
	caret?: number,
): MessageMention[] {
	if (mentions.length === 0 || prev === next) return [...mentions]
	const maxSuffix = Math.min(prev.length, next.length, next.length - (caret ?? 0))
	let suffix = 0
	while (suffix < maxSuffix && prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]) {
		suffix++
	}
	const maxPrefix = Math.min(prev.length, next.length) - suffix
	let prefix = 0
	while (prefix < maxPrefix && prev[prefix] === next[prefix]) prefix++
	return replaceRange(mentions, prefix, prev.length - suffix, next.length - suffix - prefix)
}

// Choosing a Moyen: `@query` becomes `@Name `, the caret after the space.
export function insertMention(
	text: string,
	mentions: readonly MessageMention[],
	trigger: MentionTrigger,
	caret: number,
	candidate: MentionCandidate,
): { text: string; mentions: MessageMention[]; caret: number } {
	const written = `@${candidate.name}`
	const inserted = `${written} `
	const moved = replaceRange(mentions, trigger.start, caret, inserted.length)
	const mention = { assetId: candidate.id, start: trigger.start, length: written.length }
	return {
		text: text.slice(0, trigger.start) + inserted + text.slice(caret),
		mentions: [...moved, mention].sort((a, b) => a.start - b.start),
		caret: trigger.start + inserted.length,
	}
}

// Retour arrière right at the end of a mention takes the whole name away.
export function removeMentionBefore(
	text: string,
	mentions: readonly MessageMention[],
	caret: number,
): { text: string; mentions: MessageMention[]; caret: number } | null {
	const mention = mentions.find((m) => m.start + m.length === caret)
	if (!mention) return null
	return {
		text: text.slice(0, mention.start) + text.slice(caret),
		mentions: replaceRange(mentions, mention.start, caret, 0),
		caret: mention.start,
	}
}

// What is sent: the text trimmed, the mentions moved with it.
export function trimWithMentions(
	text: string,
	mentions: readonly MessageMention[],
): { text: string; mentions: MessageMention[] } {
	const trimmed = text.trim()
	const lead = text.length - text.trimStart().length
	return { text: trimmed, mentions: shiftMentions(mentions, -lead) }
}
