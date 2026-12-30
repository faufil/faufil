import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DocType, type IndexDoc, type RawResult, groupByPage } from '../src/search/page-results'
import { DOCS_ROOT } from './served-urls'

// La recherche du site rejouée sur l'index construit (`build/search-index.json`), comme le fait
// le navigateur : mêmes requêtes, même ordre que `@easyops-cn/docusaurus-search-local` 0.48
// (dist/client/client/theme/worker.js, utils/smartQueries.js, utils/sortSearchResults.js), pour
// des mots latins. lunr vient du greffon : la doc n'en dépend pas directement.

type LunrIndex = {
	query(fn: (q: { term(value: string, opts: object): void }) => void): {
		ref: string
		score: number
		matchData: { metadata: RawResult['metadata'] }
	}[]
}
type Lunr = {
	Index: { load(json: unknown): LunrIndex }
	Query: { presence: { REQUIRED: number }; wildcard: { NONE: number; TRAILING: number } }
	stopWordFilter: (token: string) => string | undefined
	fr: { stopWordFilter: (token: string) => string | undefined }
	multiLanguage(...languages: string[]): unknown
}

const LANGUAGES = ['fr', 'en']

let loaded: Lunr | undefined

function loadLunr(): Lunr {
	if (loaded) return loaded
	const plugin = createRequire(join(DOCS_ROOT, 'package.json')).resolve(
		'@easyops-cn/docusaurus-search-local',
	)
	const require = createRequire(plugin)
	const lunr = require('lunr') as Lunr
	require('lunr-languages/lunr.stemmer.support')(lunr)
	require('lunr-languages/lunr.fr')(lunr)
	require('lunr-languages/lunr.multi')(lunr)
	lunr.multiLanguage(...LANGUAGES)
	loaded = lunr
	return lunr
}

/** Le fichier d'index d'une langue construite, s'il existe. */
function indexFile(locale: 'fr' | 'en'): string {
	return join(DOCS_ROOT, 'build', locale === 'en' ? 'en' : '', 'search-index.json')
}

const hasBuild = () => existsSync(indexFile('fr')) && existsSync(indexFile('en'))

type Term = { value: string; maybeTyping?: boolean }

function queries(lunr: Lunr, input: string): { tokens: string[]; term: Term[]; typing: boolean }[] {
	const tokens = input.toLowerCase().match(/[^-\s]+/g) ?? []
	if (tokens.length === 0) return []
	const term: Term[] = tokens.map((value) => ({ value }))
	term[term.length - 1].maybeTyping = true
	const stop = [lunr.fr.stopWordFilter, lunr.stopWordFilter]
	const filtered = term.filter((t) => stop.every((f) => f(t.value)))
	const terms = [term]
	if (filtered.length < term.length && filtered.length > 0) terms.push(filtered)
	const extra: Term[][] = []
	if (filtered.length > 2) {
		for (let i = filtered.length - 1; i >= 0; i -= 1) {
			extra.push(filtered.slice(0, i).concat(filtered.slice(i + 1)))
		}
	}
	const typing = (list: Term[][]) => list.filter((t) => t[t.length - 1].maybeTyping)
	const toQueries = (list: Term[][], isTyping: boolean) =>
		list.map((t) => ({ tokens: t.map((x) => x.value), term: t, typing: isTyping }))
	return [
		...toQueries(terms, false),
		...toQueries(typing(terms), true),
		...toQueries(extra, false),
		...toQueries(typing(extra), true),
	]
}

function sortResults(results: (RawResult & { index?: number })[]) {
	results.forEach((item, index) => {
		item.index = index
	})
	const childTypes: number[] = [DocType.Heading, DocType.Content, DocType.Description]
	const pageIndex = (r: RawResult & { index?: number }) => {
		const i =
			childTypes.includes(r.type) && r.page ? results.findIndex((x) => x.document === r.page) : -1
		return i === -1 ? (r.index ?? 0) : i
	}
	results.sort((a, b) => {
		const pa = pageIndex(a)
		const pb = pageIndex(b)
		if (pa !== pb) return pa - pb
		const diff = (b.type === 0 ? 1 : 0) - (a.type === 0 ? 1 : 0)
		return diff === 0 ? (a.index ?? 0) - (b.index ?? 0) : diff
	})
}

/** Une recherche sur l'index construit d'une langue, comme `searchByWorker(…, 100)`. */
function searcher(locale: 'fr' | 'en'): (input: string) => RawResult[] {
	const lunr = loadLunr()
	const json = JSON.parse(readFileSync(indexFile(locale), 'utf8')) as {
		documents: IndexDoc[]
		index: unknown
	}[]
	const indexes = json.map(({ documents, index }, type) => ({
		type,
		documents,
		index: lunr.Index.load(index),
	}))
	const limit = 100
	return (input) => {
		const results: RawResult[] = []
		search: for (const { tokens, term, typing } of queries(lunr, input)) {
			for (const { documents, index, type } of indexes) {
				const found = index
					.query((q) => {
						for (const item of term) {
							q.term(item.value, {
								presence: lunr.Query.presence.REQUIRED,
								wildcard:
									typing && item.maybeTyping
										? lunr.Query.wildcard.TRAILING
										: lunr.Query.wildcard.NONE,
							})
						}
					})
					.slice(0, limit)
					.filter((r) => !results.some((item) => item.document.i.toString() === r.ref))
					.slice(0, limit - results.length)
				for (const r of found) {
					const document = documents.find((d) => d.i.toString() === r.ref) as IndexDoc
					results.push({
						document,
						type,
						page: type !== DocType.Title && indexes[0].documents.find((d) => d.i === document.p),
						metadata: r.matchData.metadata,
						tokens,
					})
				}
				if (results.length >= limit) break search
			}
		}
		sortResults(results)
		return results
	}
}

// La recherche sur l'index construit. Lancer `pnpm --filter @faufil/docs build` avant :
// sans le dossier `build/`, ces tests sont sautés (l'image Docker les lance après sa construction).

const FIRST: Record<'fr' | 'en', [string, string][]> = {
	fr: [
		['voiture', '/equipe/moyens-et-equipes'],
		['photo de profil', '/app-terrain/utilisation'],
		['push', '/app-terrain/depannage'],
		['perdu', '/securite/sos'],
		['mot de passe oublié', '/app-terrain/connexion'],
		['téléphone', '/app-terrain'],
		['sonnerie', '/app-terrain/depannage'],
		['GPS', '/app-terrain/suivi-position'],
		['nouveautés', '/ressources/nouveautes'],
	],
	en: [
		['car', '/en/equipe/moyens-et-equipes'],
		['profile photo', '/en/app-terrain/utilisation'],
		['push', '/en/app-terrain/depannage'],
		['lost', '/en/securite/sos'],
		['forgot password', '/en/app-terrain/connexion'],
		['phone', '/en/app-terrain'],
		['GPS', '/en/app-terrain/suivi-position'],
		["what's new", '/en/ressources/nouveautes'],
	],
}

// `pnpm test:search` (image Docker) exige l'index : un index absent ou déplacé y est une erreur.
if (process.env.SEARCH_INDEX_REQUIRED && !hasBuild()) throw new Error('Index de recherche absent')

describe.skipIf(!hasBuild())('recherche sur l’index construit', () => {
	for (const locale of ['fr', 'en'] as const) {
		let search: ReturnType<typeof searcher> | undefined
		const pages = (q: string) => {
			search ??= searcher(locale)
			return groupByPage(search(q))
		}

		it.each(FIRST[locale])(`${locale} : « %s » donne d’abord %s`, (query, url) => {
			expect(pages(query)[0]?.url).toBe(url)
		})

		it(`${locale} : aucune note de version dans les résultats`, () => {
			for (const q of ['push', 'sos', 'photo', 'version']) {
				expect(pages(q).map((p) => p.url)).not.toContainEqual(
					expect.stringContaining('notes-de-version'),
				)
			}
		})

		it(`${locale} : une seule carte par page`, () => {
			const urls = pages('sos').map((p) => p.url)
			expect(urls.length).toBeGreaterThan(0)
			expect(new Set(urls).size).toBe(urls.length)
		})
	}
})
