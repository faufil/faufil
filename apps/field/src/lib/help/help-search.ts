import { type HelpPageContent, blockTexts } from './help-content'

// Search across the embedded help, on the phone: titles and every embedded sentence,
// from 2 characters, without regard to accents or case.

export const MIN_QUERY_LENGTH = 2

export interface HelpSearchResult {
	pageId: string
	// Title of the section the sentence comes from; null for the page's summary or intro.
	section: string | null
	sentence: string
	// [start, end) of the match inside `sentence`, null when only the title matched.
	highlight: [number, number] | null
}

/** Lowercase, without diacritics, one apostrophe: « Météo » gives « meteo », « n’est » « n'est ». */
export function foldForSearch(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase()
}

// The folded text, and for each of its characters the index it came from in the original.
function foldWithMap(text: string): { folded: string; origin: number[] } {
	let folded = ''
	const origin: number[] = []
	for (let i = 0; i < text.length; i++) {
		const piece = foldForSearch(text[i])
		folded += piece
		for (let k = 0; k < piece.length; k++) origin.push(i)
	}
	return { folded, origin }
}

function findIn(sentence: string, query: string): [number, number] | null {
	const { folded, origin } = foldWithMap(sentence)
	const at = folded.indexOf(query)
	if (at === -1) return null
	return [origin[at], origin[at + query.length - 1] + 1]
}

function sentencesOf(text: string): string[] {
	return text
		.split(/(?<=[.!?…])\s+|\n/)
		.map((sentence) => sentence.trim())
		.filter(Boolean)
}

// Where a page's sentences come from, in reading order.
function* passages(page: HelpPageContent): Generator<{ section: string | null; text: string }> {
	yield { section: null, text: page.description }
	for (const block of page.intro) {
		for (const text of blockTexts(block)) yield { section: null, text }
	}
	for (const section of page.sections) {
		yield { section: section.title, text: section.title }
		for (const block of section.blocks) {
			for (const text of blockTexts(block)) yield { section: section.title, text }
		}
	}
}

function firstMatch(page: HelpPageContent, query: string): HelpSearchResult | null {
	for (const { section, text } of passages(page)) {
		for (const sentence of sentencesOf(text)) {
			const highlight = findIn(sentence, query)
			if (highlight) return { pageId: page.id, section, sentence, highlight }
		}
	}
	return null
}

/**
 * One result per matching page, those whose title matches first, each group in the order
 * of `pages`. Null while the query is too short to search.
 */
export function searchHelp(pages: HelpPageContent[], rawQuery: string): HelpSearchResult[] | null {
	const query = foldForSearch(rawQuery.trim())
	if (query.length < MIN_QUERY_LENGTH) return null
	const byTitle: HelpSearchResult[] = []
	const byText: HelpSearchResult[] = []
	for (const page of pages) {
		const titleMatches = [page.title, page.label].some((t) => foldForSearch(t).includes(query))
		const match = firstMatch(page, query)
		if (titleMatches) {
			byTitle.push(
				match ?? { pageId: page.id, section: null, sentence: page.description, highlight: null },
			)
		} else if (match) byText.push(match)
	}
	return [...byTitle, ...byText]
}
