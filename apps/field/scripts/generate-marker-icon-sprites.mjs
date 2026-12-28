#!/usr/bin/env node
// Regenerates apps/field/src/assets/map-icons/poi-*.png (SDF sprites) for every
// IconName a POI Type can carry (packages/domain/src/icon.ts's ICON_NAMES),
// plus a fixed teammate-dot shape — per the chosen approach
// (one white-on-transparent sprite per icon *shape*, tinted/rotated per
// feature at render time, not one PNG per icon×color combination) and
// this script's scope (the full icon set, not just the self-marker's single
// glyph that once had one hand-made PNG). Run with:
//   node apps/field/scripts/generate-marker-icon-sprites.mjs
//
// The generated sprites are derived from Lucide icons (ISC): the licence notice lives in
// apps/field/src/assets/map-icons/LICENSE-lucide.txt and must stay next to them (see NOTICE.md).
// 29 sprites are drawn from Tabler Icons (MIT): LICENSE-tabler.txt, same folder.
//
// Deliberately does NOT `import` anything from `lucide-react-native` itself:
// that package's `Icon.mjs` imports `react-native-svg`, which pulls in the
// real `react-native` package, whose own entry point uses Flow syntax
// (`import typeof * as X from './index.js.flow'`) plain Node can't parse —
// confirmed by trying it first. Instead, this reads each icon's own
// generated source file as plain text and extracts its `iconNode` literal
// (an array of `[tag, attrs]` pairs — the same shape as
// lucide-react-native's own `createLucideIcon` calls) directly, with no
// module execution needed.
//
// Icon *names* can differ from their source *file*: some are aliases
// (e.g. `AlertTriangle` -> `triangle-alert.mjs`, `ParkingCircle` ->
// `circle-parking.mjs` — see packages/domain/src/icon.ts's own comment on
// this), resolved here the same way the package's own `lucide-react-native.mjs`
// index does it: `export { default as AlertTriangle, ... } from
// './icons/triangle-alert.mjs'` — parsed directly rather than guessed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUTPUT_DIR = path.join(__dirname, '../src/assets/map-icons')
const SPRITE_SIZE = 64

const LUCIDE_MAIN_FILE = execFileSync('node', ['-p', 'require.resolve("lucide-react-native")'], {
	cwd: __dirname,
})
	.toString()
	.trim()
// `require.resolve` lands on `dist/cjs/index.js` — walk up to the package
// root (three levels: cjs/ -> dist/ -> package root) rather than assuming a
// fixed relative depth from an ESM path we never actually resolved.
const LUCIDE_PKG_DIR = path.dirname(path.dirname(path.dirname(LUCIDE_MAIN_FILE)))
const ICONS_DIR = path.join(LUCIDE_PKG_DIR, 'dist/esm/icons')
const INDEX_FILE = path.join(LUCIDE_PKG_DIR, 'dist/esm/lucide-react-native.mjs')

// Read straight from packages/domain/src/icon.ts's `ICON_NAMES` array — the
// source of truth — as plain text (same discipline as `extractIconNode`
// below: this app's Node scripts have no TS toolchain, so the file is never
// `import`ed, just parsed for the quoted string literals inside the
// `export const ICON_NAMES = [...] as const` block). This closes the
// fragility a hand-copied list used to carry: adding an icon to the domain
// package used to require remembering to also update this file by hand, with
// nothing catching a forgotten sync (a marker with no sprite, silently).
const DOMAIN_ICON_FILE = path.join(__dirname, '../../../packages/domain/src/icon.ts')

function readIconNames() {
	const source = readFileSync(DOMAIN_ICON_FILE, 'utf8')
	const arrayStart = source.indexOf('export const ICON_NAMES = [')
	if (arrayStart === -1) throw new Error(`ICON_NAMES not found in ${DOMAIN_ICON_FILE}`)
	const arrayEnd = source.indexOf('] as const', arrayStart)
	const arrayLiteral = source.slice(arrayStart + 'export const ICON_NAMES = '.length, arrayEnd + 1)
	// Strip `//` comments (the section headers) before parsing as JSON — the
	// literal itself is just an array of double-quoted... actually single-quoted
	// strings, so swap quote style first.
	const withoutComments = arrayLiteral.replace(/\/\/.*$/gm, '')
	return JSON.parse(withoutComments.replace(/'/g, '"').replace(/,\s*]/, ']'))
}

const ICON_NAMES = readIconNames()

function buildNameToFileMap() {
	const indexSource = readFileSync(INDEX_FILE, 'utf8')
	const map = new Map()
	const lineRegex = /export \{([^}]+)\} from '(\.\/icons\/[\w-]+\.mjs)';/g
	for (const match of indexSource.matchAll(lineRegex)) {
		const [, aliasList, relativePath] = match
		for (const alias of aliasList.split(',')) {
			const nameMatch = alias.match(/default as (\w+)/)
			if (nameMatch)
				map.set(nameMatch[1], path.join(LUCIDE_PKG_DIR, 'dist/esm', relativePath.slice(2)))
		}
	}
	return map
}

// Since lucide 1.9x each icon file holds `const __iconData = { name, size,
// node: [...] };` and calls `createLucideIcon(__iconData)`.
function extractIconNode(filePath) {
	const source = readFileSync(filePath, 'utf8')
	const marker = 'const __iconData = '
	const objectStart = source.indexOf(marker)
	if (objectStart === -1) throw new Error(`no __iconData literal found in ${filePath}`)
	const objectEnd = source.indexOf('};', objectStart)
	const objectLiteral = source.slice(objectStart + marker.length, objectEnd + 1)
	// Pure data (string/number literals, object/array literals) — no
	// identifiers or function calls in these generated files, safe to
	// evaluate directly as an isolated expression.
	return vm.runInNewContext(`(${objectLiteral})`, {}).node
}

// The icons Lucide doesn't ship, drawn once in @faufil/domain (Tabler
// copies and Faufil's own drawings, see its LICENSE-tabler.txt).
const EXTRA_ICON_NODES = JSON.parse(
	readFileSync(
		path.join(__dirname, '../../../packages/domain/src/icon-nodes/extra-icon-nodes.json'),
		'utf8',
	),
)

// Same stroke/fill defaults lucide-react-native's own Icon.mjs applies
// (defaultAttributes.mjs) — white instead of "currentColor" since this is a
// static SDF sprite tinted per-feature at render time (iconColor), not a
// React element taking a `color` prop.
function shapesFor(iconNode, indent) {
	return iconNode
		.map(([tag, attrs, children]) => {
			const attrPairs = Object.entries(attrs)
				.filter(([key]) => key !== 'key')
				.map(([key, value]) => `${key}="${value}"`)
				.join(' ')
			// Lucide 1.9x nodes may nest children (a third tuple element).
			if (children?.length)
				return `${indent}<${tag} ${attrPairs}>\n${shapesFor(children, `${indent}\t`)}\n${indent}</${tag}>`
			return `${indent}<${tag} ${attrPairs} />`
		})
		.join('\n')
}

function svgFor(iconNode) {
	const shapes = shapesFor(iconNode, '\t')
	return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\n${shapes}\n</svg>\n`
}

function kebabCase(name) {
	return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

function writeSprite(slug, svgContent) {
	const svgPath = path.join(OUTPUT_DIR, `${slug}.svg`)
	const pngPath = path.join(OUTPUT_DIR, `${slug}.png`)
	writeFileSync(svgPath, svgContent)
	execFileSync('rsvg-convert', [
		'-w',
		String(SPRITE_SIZE),
		'-h',
		String(SPRITE_SIZE),
		svgPath,
		'-o',
		pngPath,
	])
	console.log(`generated ${pngPath}`)
}

mkdirSync(OUTPUT_DIR, { recursive: true })

// Names whose Lucide export differs. Both apps import the same export.
const LUCIDE_EXPORT = { HouseCrack: 'HouseCrackGround' }

const nameToFile = buildNameToFileMap()
for (const name of ICON_NAMES) {
	const lucideName = LUCIDE_EXPORT[name] ?? name
	const iconNode =
		EXTRA_ICON_NODES[name] ??
		extractIconNode(
			nameToFile.get(lucideName) ?? path.join(ICONS_DIR, `${kebabCase(lucideName)}.mjs`),
		)
	writeSprite(`poi-${kebabCase(name)}`, svgFor(iconNode))
}

// A teammate's marker has no POI Type / arbitrary icon — always this one
// fixed dot shape, tinted with the teammate tint color at render time (same
// per-feature iconColor mechanism as every POI sprite above).
writeSprite(
	'teammate-dot',
	'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">\n\t<circle cx="12" cy="12" r="9" fill="white" />\n</svg>\n',
)

console.log(`\n${ICON_NAMES.length + 1} marker icon sprites generated in ${OUTPUT_DIR}`)
