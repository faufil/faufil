#!/usr/bin/env node
// L'aide de l'App Terrain, lisible sans réseau.
//
// Lit les pages `app: true` d'apps/docs, en français et en anglais, et écrit le contenu que
// l'App Terrain embarque : apps/field/src/lib/help/help-pages.json. Les pages des cinq
// rubriques gardent quatre sections de leur plan (« À quoi ça sert », « Côté terrain »,
// « Sans réseau », « Limites et problèmes fréquents ») ; celles de « Démarrer »
// (app-terrain/) sont gardées en entier.
//
// Il échoue sur une syntaxe qu'il ne sait pas rendre (tableau, code, HTML…), sur une page
// sans `icon` ni `description`, et sur une icône que l'app ne connaît pas
// (apps/field/src/lib/help/help-icons.ts). Les images et les vidéos sont ignorées.
// Une pastille du texte (`:pastille[Auto-hébergement]`) devient « Auto-hébergement : »
// devant le texte : sans elle, une limite paraîtrait valable pour tout le monde.
//
//   node apps/docs/scripts/field-help.mjs   écrit le fichier
//
// Le fichier n'est pas commité : Metro, Jest et `typecheck` de l'App Terrain le
// produisent avant de le lire (apps/field/build-help-pages.js). Une page modifiée passe dans
// l'app à la construction ou aux tests suivants.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FEATURE_DIRS, PLAN, PLAN_EN } from '../src/page-plans.ts'
import { PASTILLES } from '../src/pastilles.ts'

const DOCS_ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const REPO_ROOT = join(DOCS_ROOT, '..', '..')
export const SOURCES = {
	fr: join(DOCS_ROOT, 'docs'),
	en: join(DOCS_ROOT, 'i18n', 'en', 'docusaurus-plugin-content-docs', 'current'),
}
export const OUTPUT = join(REPO_ROOT, 'apps', 'field', 'src', 'lib', 'help', 'help-pages.json')
const ICONS_FILE = join(REPO_ROOT, 'apps', 'field', 'src', 'lib', 'help', 'help-icons.ts')
const SITE = { fr: 'https://docs.faufil.org', en: 'https://docs.faufil.org/en' }

// Sections gardées des pages de rubrique, par leur place dans le plan (page-plans.ts).
const KEPT_SECTIONS = { 0: 'purpose', 3: 'field', 4: 'offline', 5: 'limits' }
const START_DIR = 'app-terrain'
const NOTE_TONES = {
	tip: 'info',
	note: 'info',
	info: 'info',
	warning: 'warning',
	caution: 'warning',
	danger: 'danger',
}
const MEDIA_URL = /^\/(img|videos)\/.+\.(webp|png|jpe?g|svg|mp4|gif)$/

class HelpSyntaxError extends Error {}

// ─── Front matter ────────────────────────────────────────────────────────────

function splitFrontMatter(source, file) {
	const lines = source.split('\n')
	if (lines[0] !== '---') return { meta: {}, body: lines }
	const end = lines.indexOf('---', 1)
	if (end === -1) throw new HelpSyntaxError(`${file} : front matter non fermé`)
	const meta = {}
	for (const line of lines.slice(1, end)) {
		const match = line.match(/^([a-z_]+):\s*(.*)$/)
		if (match) meta[match[1]] = unquote(match[2].trim())
	}
	return { meta, body: lines.slice(end + 1) }
}

function unquote(value) {
	const quoted = value.match(/^(['"])(.*)\1$/)
	return quoted ? quoted[2] : value
}

// ─── Texte en ligne ──────────────────────────────────────────────────────────

/**
 * Découpe une ligne de texte en morceaux `{ text, bold?, href? | page? }`. Le gras, l'italique
 * (rendu sans style), le code en ligne (rendu tel quel) et les liens sont lus ; le HTML et un
 * marqueur non fermé font échouer.
 */
export function parseInline(text, ctx) {
	const spans = []
	readInline(withPastilles(text, ctx), { bold: false }, spans, ctx)
	return mergeSpans(spans)
}

const PASTILLE = / *:pastille\[([^\]]*)\](?:\{[^}]*\})?/g

/**
 * Retire les pastilles d'un texte et met leur nom devant : « Auto-hébergement : », dans le gras
 * de tête s'il y en a un (le titre d'une limite).
 */
export function withPastilles(text, ctx) {
	const labels = []
	const rest = text
		.replace(PASTILLE, (_, value) => {
			const pastille = PASTILLES[value]
			if (!pastille) fail(ctx, `pastille inconnue « ${value} »`)
			labels.push(ctx.locale === 'fr' ? `${value} : ` : `${pastille.en}: `)
			return ''
		})
		.trim()
	if (labels.length === 0) return text
	const prefix = labels.join('')
	return rest.startsWith('**') ? `**${prefix}${rest.slice(2)}` : `${prefix}${rest}`
}

function readInline(text, style, spans, ctx) {
	let i = 0
	let plain = ''
	const flush = () => {
		if (plain) spans.push(span(plain, style))
		plain = ''
	}
	while (i < text.length) {
		const rest = text.slice(i)
		const special = matchSpecial(rest, ctx)
		if (!special) {
			// `\\x` is a literal `x`.
			const escaped = rest[0] === '\\' && rest.length > 1
			plain += escaped ? rest[1] : rest[0]
			i += escaped ? 2 : 1
			continue
		}
		flush()
		if (special.kind === 'code') spans.push(span(special.inner, style))
		else readInline(special.inner, innerStyle(special, style, ctx), spans, ctx)
		i += special.length
	}
	flush()
}

// Italic is read but not styled: the app has no italic face.
function innerStyle(special, style, ctx) {
	if (special.kind === 'bold') return { ...style, bold: true }
	if (special.kind === 'link') return { ...style, ...resolveLink(special.url, ctx) }
	return style
}

function matchSpecial(rest, ctx) {
	if (rest.startsWith('**')) return delimited(rest, '**', 'bold', ctx)
	if (rest[0] === '*') return delimited(rest, '*', 'italic', ctx)
	if (rest[0] === '`') return code(rest, ctx)
	if (/^<[a-zA-Z/!]/.test(rest)) fail(ctx, 'HTML')
	if (rest.startsWith('![')) fail(ctx, 'image au milieu du texte')
	if (rest[0] === '[') return link(rest, ctx)
	// L'icône d'un geste (`### :icone[nom] Titre`) : l'app ne la montre pas.
	const icon = rest.match(GESTURE_ICON)
	if (icon) return { kind: 'icon', inner: '', length: icon[0].length }
	return null
}

// Inline code is shown as plain text, as written: the app has no monospace face.
function code(rest, ctx) {
	const end = rest.indexOf('`', 1)
	if (end === -1) fail(ctx, 'code en ligne non fermé')
	return { kind: 'code', inner: rest.slice(1, end), length: end + 1 }
}

function delimited(rest, marker, kind, ctx) {
	let end = rest.indexOf(marker, marker.length)
	// `*` seul ne ferme pas sur le début d'un `**`.
	while (marker === '*' && end !== -1 && rest[end + 1] === '*') {
		end = rest.indexOf(marker, end + 2)
	}
	if (end === -1) fail(ctx, `« ${marker} » non fermé`)
	return { kind, inner: rest.slice(marker.length, end), length: end + marker.length }
}

function link(rest, ctx) {
	const match = rest.match(/^\[((?:[^\]\\]|\\.)*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/)
	if (!match) fail(ctx, 'lien mal formé')
	return { kind: 'link', inner: match[1], url: match[2], length: match[0].length }
}

function resolveLink(url, ctx) {
	if (/^(https?:|mailto:)/.test(url)) return { href: url }
	// Une ancre de la même page : la page est déjà ouverte, le texte reste sans lien.
	if (url.startsWith('#')) return {}
	if (!url.startsWith('/')) fail(ctx, `lien relatif « ${url} »`)
	const path = url
		.split('#')[0]
		.replace(/\/$/, '')
		.replace(/\/index$/, '')
	const page = path.slice(1)
	if (ctx.embedded.has(page)) {
		ctx.links.push(page)
		return { page }
	}
	return { href: `${SITE[ctx.locale]}${url}` }
}

function span(text, style) {
	const out = { text }
	if (style.bold) out.bold = true
	if (style.href) out.href = style.href
	if (style.page) out.page = style.page
	return out
}

function sameStyle(a, b) {
	return a.bold === b.bold && a.href === b.href && a.page === b.page
}

function mergeSpans(spans) {
	const out = []
	for (const s of spans) {
		const last = out.at(-1)
		if (last && sameStyle(last, s)) last.text += s.text
		else out.push({ ...s })
	}
	return out
}

// ─── Blocs ───────────────────────────────────────────────────────────────────

const LIST_ITEM = /^( *)([-*]|\d+\.) +(.*)$/
const HEADING = /^(#{2,6}) +(.*?)(?: *\{#[^}]+\})? *$/
const FENCE_OPEN = /^:::([a-z]+)(?:\[([^\]]*)\]| +(.+))? *$/
// `::groupe[Préparer]` : un intertitre entre les gestes.
const LEAF_DIRECTIVE = /^::([a-z]+)\[([^\]]*)\] *$/
const GESTURE_ICON = /^:icone\[[a-z0-9-]+\] */

function isBlockStart(line) {
	return HEADING.test(line) || line.startsWith('::') || LIST_ITEM.test(line) || isRejected(line)
}

function isRejected(line) {
	return /^ *(\||>|```|~~~|<[a-zA-Z/!]|import |export )/.test(line)
}

/** Lit des lignes de Markdown en blocs : p, h, ul, ol, note. */
export function parseBlocks(lines, ctx) {
	const blocks = []
	let i = 0
	while (i < lines.length) {
		const line = lines[i]
		if (!line.trim()) {
			i++
			continue
		}
		const read = readBlock(lines, i, ctx)
		if (read.block) blocks.push(...[read.block].flat())
		i = read.next
	}
	return blocks
}

function readBlock(lines, i, ctx) {
	const line = lines[i]
	if (isRejected(line)) fail(ctx, `syntaxe non rendue : « ${line.trim().slice(0, 40)} »`)
	const heading = line.match(HEADING)
	if (heading) return { block: { type: 'h', spans: parseInline(heading[2], ctx) }, next: i + 1 }
	if (line.startsWith(':::')) return readFence(lines, i, ctx)
	if (line.startsWith('::')) return readLeafDirective(line, i, ctx)
	if (LIST_ITEM.test(line)) return readList(lines, i, ctx)
	return readParagraph(lines, i, ctx)
}

function readParagraph(lines, start, ctx) {
	let i = start
	const parts = []
	while (i < lines.length && lines[i].trim() && (i === start || !isBlockStart(lines[i]))) {
		parts.push(lines[i].trim())
		i++
	}
	const text = parts
		.map((part, index) => {
			const last = index === parts.length - 1
			if (part.endsWith('\\')) return `${part.slice(0, -1).trimEnd()}${last ? '' : '\n'}`
			return last ? part : `${part} `
		})
		.join('')
	if (isMedia(text)) return { block: null, next: i }
	return { block: { type: 'p', spans: parseInline(text, ctx) }, next: i }
}

function isMedia(text) {
	const match = text.match(/^!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/)
	return Boolean(match && MEDIA_URL.test(match[1]))
}

function readFence(lines, start, ctx) {
	const open = lines[start].match(FENCE_OPEN)
	if (!open) fail(ctx, `encadré mal formé : « ${lines[start]} »`)
	const end = lines.findIndex((line, index) => index > start && line.trim() === ':::')
	if (end === -1) fail(ctx, `encadré « ${open[1]} » non fermé`)
	const inner = lines.slice(start + 1, end)
	if (inner.some((line) => line.startsWith(':::'))) fail(ctx, 'encadré dans un encadré')
	const [, name, bracketTitle, spaceTitle] = open
	const title = bracketTitle ?? spaceTitle
	const blocks = parseBlocks(inner, ctx)
	return { block: fenceBlock(name, title, blocks, ctx), next: end + 1 }
}

function readLeafDirective(line, i, ctx) {
	const leaf = line.match(LEAF_DIRECTIVE)
	if (!leaf || leaf[1] !== 'groupe') fail(ctx, `directive inconnue : « ${line.trim()} »`)
	return { block: { type: 'h', spans: parseInline(leaf[2], ctx) }, next: i + 1 }
}

// `:::cartes` et `:::reperes` deviennent des listes, avec leur titre au-dessus.
// `:::details` (« Plus de détails » replié sur le site) est rendu déplié.
function fenceBlock(name, title, blocks, ctx) {
	if (name === 'details') return blocks
	if (name === 'cartes' || name === 'reperes') {
		const heading = title ? [{ type: 'h', spans: parseInline(title, ctx) }] : []
		return [...heading, ...blocks]
	}
	const tone = NOTE_TONES[name]
	if (!tone) fail(ctx, `encadré « :::${name} » inconnu`)
	const note = { type: 'note', tone, blocks }
	if (title) note.title = title
	return note
}

function readList(lines, start, ctx) {
	const first = lines[start].match(LIST_ITEM)
	const indent = first[1].length
	const ordered = /\d/.test(first[2])
	const items = []
	let i = start
	while (i < lines.length) {
		const item = lines[i].match(LIST_ITEM)
		if (!item || item[1].length !== indent || /\d/.test(item[2]) !== ordered) break
		const contentIndent = indent + item[2].length + 1
		const content = [item[3]]
		i++
		while (i < lines.length && belongsToItem(lines, i, indent)) {
			content.push(lines[i].slice(Math.min(contentIndent, leading(lines[i]))))
			i++
		}
		items.push(parseBlocks(trimTrailingBlank(content), ctx))
	}
	return { block: { type: ordered ? 'ol' : 'ul', items }, next: i }
}

function leading(line) {
	return line.length - line.trimStart().length
}

// Une ligne appartient à l'élément en cours si elle est plus indentée que son marqueur,
// ou si c'est une ligne vide suivie d'une telle ligne.
function belongsToItem(lines, i, indent) {
	const line = lines[i]
	if (line.trim()) return leading(line) > indent
	const next = lines.slice(i + 1).find((candidate) => candidate.trim())
	return next !== undefined && leading(next) > indent
}

function trimTrailingBlank(content) {
	const out = [...content]
	while (out.length && !out.at(-1).trim()) out.pop()
	return out
}

function fail(ctx, message) {
	throw new HelpSyntaxError(`${ctx.file} : ${message}`)
}

// ─── Pages ───────────────────────────────────────────────────────────────────

function markdownFiles(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) return entry.name.startsWith('_') ? [] : markdownFiles(path)
		return entry.name.endsWith('.md') ? [path] : []
	})
}

function pageId(root, file) {
	return relative(root, file)
		.replace(/\.md$/, '')
		.replace(/\/index$/, '')
}

function rubricOf(id, file) {
	const dir = id.split('/')[0]
	if (dir === START_DIR) return 'demarrer'
	if (FEATURE_DIRS.includes(dir)) return dir
	throw new HelpSyntaxError(`${file} : « app: true » hors des rubriques de l'App Terrain`)
}

/** Découpe le corps en préambule (avant le premier `##`) et sections `##`. */
function splitSections(body) {
	const h1 = body.findIndex((line) => /^# /.test(line))
	const lines = h1 === -1 ? body : body.slice(h1 + 1)
	const sections = []
	let current = { title: null, lines: [] }
	for (const line of lines) {
		const h2 = line.match(/^## +(.*?)(?: *\{#[^}]+\})? *$/)
		if (h2) {
			sections.push(current)
			current = { title: h2[1], lines: [] }
		} else current.lines.push(line)
	}
	sections.push(current)
	return { preamble: sections[0].lines, sections: sections.slice(1) }
}

function sectionKind(rubric, title, locale) {
	if (rubric === 'demarrer') return null
	const index = (locale === 'fr' ? PLAN : PLAN_EN).indexOf(title)
	return KEPT_SECTIONS[index] ?? 'dropped'
}

function buildPage(source, id, file, locale, embedded, icons) {
	const { meta, body } = splitFrontMatter(source, file)
	const rubric = rubricOf(id, file)
	if (!meta.icon) throw new HelpSyntaxError(`${file} : « icon » manque`)
	if (!icons.has(meta.icon)) {
		throw new HelpSyntaxError(`${file} : icône « ${meta.icon} » inconnue de l'App Terrain`)
	}
	if (!meta.description) throw new HelpSyntaxError(`${file} : « description » manque`)
	if (!meta.title) throw new HelpSyntaxError(`${file} : « title » manque`)
	const ctx = { file: relative(REPO_ROOT, file), locale, embedded, links: [] }
	const { preamble, sections } = splitSections(body)
	const kept = sections
		.map((section) => ({ ...section, title: withPastilles(section.title, ctx) }))
		.map((section) => ({ ...section, kind: sectionKind(rubric, section.title, locale) }))
		.filter((section) => section.kind !== 'dropped')
		.map((section) => ({
			title: section.title,
			...(section.kind ? { kind: section.kind } : {}),
			blocks: parseBlocks(section.lines, ctx),
		}))
	const page = {
		id,
		rubric,
		order: Number(meta.sidebar_position ?? 0),
		title: meta.title,
		label: meta.sidebar_label ?? meta.title,
		description: meta.description,
		icon: meta.icon,
		intro: parseBlocks(preamble, ctx),
		sections: kept,
	}
	page.related = [...new Set(ctx.links)].filter((linked) => linked !== id)
	return page
}

function isAppPage(source) {
	return splitFrontMatter(source, '').meta.app === 'true'
}

/** Les noms d'icône déclarés dans help-icons.ts, une clé `'nom': Composant,` par ligne. */
export function readIconNames(source = readFileSync(ICONS_FILE, 'utf8')) {
	const keys = source.slice(source.indexOf('HELP_ICONS'), source.indexOf('SECTION_ICONS'))
	const names = [...keys.matchAll(/^\t'?([a-z0-9-]+)'?: [A-Z]\w*,$/gm)].map((match) => match[1])
	if (names.length === 0) throw new HelpSyntaxError(`${ICONS_FILE} : aucune icône lue`)
	return new Set(names)
}

/** Le contenu embarqué, pour les deux langues. */
export function buildHelpContent({ sources = SOURCES, icons = readIconNames() } = {}) {
	const frFiles = markdownFiles(sources.fr).filter((file) => isAppPage(readFileSync(file, 'utf8')))
	const ids = frFiles.map((file) => pageId(sources.fr, file))
	const embedded = new Set(ids)
	const content = {}
	for (const locale of ['fr', 'en']) {
		content[locale] = ids.map((id, index) => {
			const file = locale === 'fr' ? frFiles[index] : join(sources.en, `${id}.md`)
			if (!existsSync(file)) throw new HelpSyntaxError(`${file} : traduction anglaise manquante`)
			return buildPage(readFileSync(file, 'utf8'), id, file, locale, embedded, icons)
		})
		content[locale].sort((a, b) => a.rubric.localeCompare(b.rubric) || a.order - b.order)
	}
	return content
}

export function serialize(content) {
	return `${JSON.stringify(content, null, '\t')}\n`
}

// Unchanged content is not rewritten: Metro would see a change and reload.
function main() {
	const expected = serialize(buildHelpContent())
	const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : ''
	if (current !== expected) writeFileSync(OUTPUT, expected)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
