#!/usr/bin/env node
// CI guard for App Terrain's design system: `apps/field/src` had drifted
// three times (LocationDisclosureScreen, RefreshButton+PermissionDeniedScreen,
// CreatePoiSheet) because nothing automated ever caught a raw
// `react-native` Text/TextInput import or a hardcoded color literal — `pnpm lint`,
// `pnpm typecheck` and the full test suite all pass with those in place. Biome 1.9.4's
// `noRestrictedImports` can't express this rule (it only restricts a whole module
// path, not two named imports from one while leaving the module itself importable),
// so this is a small dedicated script, same idiom as check-file-size.mjs /
// check-migrations.sh.
//
// Three rules, all scoped to `apps/field/src`, all skipping test files:
//   1. No `Text` or `TextInput` imported from `react-native` — use `./components/Text`
//      instead, which defaults `fontFamily` to the bundled Lato face (see that file's
//      own comment). `components/Text.tsx` itself is exempt (it's the wrapper).
//   2. No color literal (`#rgb`, `#rrggbb`, `rgb(...)`, `rgba(...)`) in a quoted style
//      value — use a color from `useTheme()` instead.
//   3. No text under 12 px: a `fontSize` set to a number below 12, directly,
//      in a ternary branch, or through a `const` of the same file. Use `fontSize.xs`
//      or larger. No exception list: the floor holds everywhere.
//   4. No static light colors: `colors`, `palette` or `theme` imported from
//      `theme` only in a file listed in scripts/field-theme-unmigrated.txt. A migrated
//      file reads the active theme through `useTheme`/`themedStyles`. A listed file
//      that no longer imports them fails too, so the list only shrinks.
//   5. No `fontWeight` style: the weight comes from the face, `fontFamily.bold` or
//      `fontFamily.heading.semibold`. On a bundled static face, iOS swaps to the closest
//      weight in the family and Android falls back to the system font from 700 up
//      (apps/field/src/theme/index.ts).
// Rules 1 and 2 carry a small, explicitly commented per-file exception list rather than
// a heuristic, per the ticket: a heuristic ("does this file set fontFamily somewhere")
// would silently stop protecting a file the moment its one legitimate exception was
// fixed, and silently exempt a new violation that happens to sit near an unrelated
// fontFamily-setting line.

import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..')
const SRC_ROOT = 'apps/field/src'

// Rule 1 — files allowed to import `Text` and/or `TextInput` straight from
// `react-native`.
const RAW_TEXT_IMPORT_EXCEPTIONS = {
	'apps/field/src/components/Text.tsx':
		'defines the wrapper itself — it has to import the real thing.',
	'apps/field/src/components/MapSearchBar.tsx':
		'imports `TextInput` only (not `Text`) and sets `fontFamily` explicitly on its input style.',
	'apps/field/src/components/FeedbackSection.tsx':
		'imports `TextInput` only (not `Text`) and sets `fontFamily` explicitly on its input style.',
	'apps/field/src/components/SplashVersion.tsx':
		'the splash renders before the app fonts load, so it keeps the system font on purpose.',
}

// Rule 2 — files allowed a raw color literal in a style value.
const COLOR_LITERAL_EXCEPTIONS = {
	'apps/field/src/components/PoiDestinationSheet.tsx':
		"the icon roundel keeps a fixed white ring/glyph against the POI's own color regardless of theme — not a semantic token.",
	'apps/field/src/components/ZoneDetailsSheet.tsx':
		'same fixed white ring as PoiDestinationSheet, around the Zone color swatch.',
	'apps/field/src/components/BottomSheet.tsx':
		"the `rgba(0, 0, 0, 0.32)` scrim matches the design patterns spec's literal value exactly (see the comment above it) — not a themed color.",
	'apps/field/src/components/MessageBubbleGroup.tsx':
		'the `rgba(255, 255, 255, 0.22)` pill is a translucent overlay tuned against the primary-500 bubble it sits on (see the comment above it) — not a themed color.',
	'apps/field/src/components/PoiTypeChipRow.tsx':
		"same fixed white icon/label as PoiDestinationSheet, against the selected chip's own POI Type color — not a themed token.",
	'apps/field/src/lib/notifications/notification-badge.ts':
		"the Message badge's mockup colours, drawn natively into an Android notification image — not a screen style, independent of the app theme.",
}

// Rule 4 — files not yet moved to the theme hooks.
const UNMIGRATED_LIST = 'scripts/field-theme-unmigrated.txt'

function readUnmigrated() {
	return new Set(
		readFileSync(path.join(REPO_ROOT, UNMIGRATED_LIST), 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith('#')),
	)
}

function isTestFile(file) {
	return /\.(test|test-harness|spec)\.tsx?$/.test(file)
}

function listCandidateFiles() {
	const out = execFileSync(
		'git',
		['ls-files', '--', `${SRC_ROOT}/**/*.ts`, `${SRC_ROOT}/**/*.tsx`],
		{ cwd: REPO_ROOT, encoding: 'utf8' },
	)
	return out
		.split('\n')
		.filter(Boolean)
		.filter((file) => !isTestFile(file))
		.sort()
}

// Naive but sufficient here: strips `//` line comments and `/* */` block comments
// so a number like `#123456` or a comment-only example (backtick-quoted,
// like this very script's own header) never gets mistaken for a live color literal.
// Doesn't understand string-embedded `//` (e.g. a URL) — the failure direction is
// under-scanning a string that happens to contain `//`, never a false positive.
function stripComments(source) {
	return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}

const RAW_IMPORT_PATTERN = /import\s*(?:type\s*)?{([^}]*)}\s*from\s*['"]react-native['"]/g
const COLOR_LITERAL_PATTERN =
	/(['"`])(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?|rgba?\([^'"` ]*\))\1/g

function findRawTextImport(source) {
	for (const match of source.matchAll(RAW_IMPORT_PATTERN)) {
		const specifiers = match[1].split(',').map((s) => s.trim().replace(/^type\s+/, ''))
		for (const specifier of specifiers) {
			// Handles both `Text` and an aliased `Text as RNText` — the alias doesn't
			// change which component actually got imported.
			const imported = specifier.split(/\s+as\s+/)[0].trim()
			if (imported === 'Text' || imported === 'TextInput') return imported
		}
	}
	return null
}

function findColorLiteral(source) {
	const withoutComments = stripComments(source)
	const match = COLOR_LITERAL_PATTERN.exec(withoutComments)
	COLOR_LITERAL_PATTERN.lastIndex = 0
	return match ? match[2] : null
}

const THEME_IMPORT_PATTERN =
	/import\s*{([^}]*)}\s*from\s*['"](?:\.\.?\/)+(?:[\w-]+\/)*theme(?:\/index)?['"]/g
const STATIC_THEME_NAMES = new Set(['colors', 'palette', 'theme'])

/** The first of `colors`, `palette` or `theme` imported from the theme module, if any. */
export function findStaticThemeImport(source) {
	for (const match of stripComments(source).matchAll(THEME_IMPORT_PATTERN)) {
		for (const specifier of match[1].split(',')) {
			const imported = specifier
				.trim()
				.split(/\s+as\s+/)[0]
				.trim()
			if (STATIC_THEME_NAMES.has(imported)) return imported
		}
	}
	return null
}

const MIN_FONT_SIZE = 12
const NUMERIC_CONST_PATTERN = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(\d+(?:\.\d+)?)\s*(?:[;\n]|$)/g
// The value of a `fontSize:` style key or a `fontSize=` prop, up to the next comma,
// closing brace or line end.
const FONT_SIZE_PATTERN = /\bfontSize\s*[:=]\s*\{?\s*([^,}\n]+)/g
// A bare number in that value, not an operand of arithmetic: `size * 0.4` scales an
// avatar's initials and `fontSize.sm + 1` offsets a token, neither is a size alone.
const BARE_NUMBER_PATTERN = /(?<![\w.*/+-]\s*)\b(\d+(?:\.\d+)?)\b(?!\s*[*/+.\w-])/g

export function findSmallFontSize(source) {
	const code = stripComments(source)
	const constants = new Map()
	for (const match of code.matchAll(NUMERIC_CONST_PATTERN)) {
		constants.set(match[1], Number(match[2]))
	}
	for (const match of code.matchAll(FONT_SIZE_PATTERN)) {
		const value = match[1].trim()
		const constant = constants.get(value)
		if (constant !== undefined && constant < MIN_FONT_SIZE) return `${value} (${constant})`
		for (const number of value.matchAll(BARE_NUMBER_PATTERN)) {
			if (Number(number[1]) < MIN_FONT_SIZE) return number[1]
		}
	}
	return null
}

const FONT_WEIGHT_PATTERN = /\bfontWeight\s*:\s*([^,}\n]+)/

/** The value of the first `fontWeight` style key, if any. */
export function findFontWeight(source) {
	const match = FONT_WEIGHT_PATTERN.exec(stripComments(source))
	return match ? match[1].trim() : null
}

// Rule 4, for one file: a static import outside the list, or a listed file without one.
export function checkThemeMigration(file, source, unmigrated) {
	if (file.startsWith(`${SRC_ROOT}/theme/`)) return null
	const staticImport = findStaticThemeImport(source)
	if (staticImport && !unmigrated.has(file)) {
		return `imports the static \`${staticImport}\` from theme — read colors from useTheme() or themedStyles() instead (\`theme.colors\` is the same static light set).`
	}
	if (!staticImport && unmigrated.has(file)) {
		return `no longer imports static colors — remove it from ${UNMIGRATED_LIST}.`
	}
	return null
}

function fileViolations(file, unmigrated) {
	const source = readFileSync(path.join(REPO_ROOT, file), 'utf8')
	const messages = []

	const rawImport = findRawTextImport(source)
	if (rawImport && !RAW_TEXT_IMPORT_EXCEPTIONS[file]) {
		messages.push(
			`imports \`${rawImport}\` from 'react-native' — use '../components/Text' instead.`,
		)
	}

	const colorLiteral = findColorLiteral(source)
	if (colorLiteral && !COLOR_LITERAL_EXCEPTIONS[file]) {
		messages.push(
			`hardcodes the color literal ${colorLiteral} — use a color from useTheme() instead.`,
		)
	}

	const themeMigration = checkThemeMigration(file, source, unmigrated)
	if (themeMigration) messages.push(themeMigration)

	const smallFontSize = findSmallFontSize(source)
	if (smallFontSize) {
		messages.push(
			`sets fontSize to ${smallFontSize}, under ${MIN_FONT_SIZE} — use \`fontSize.xs\` or larger.`,
		)
	}

	const weight = findFontWeight(source)
	if (weight) {
		messages.push(
			`sets fontWeight to ${weight} — drop it and pick the face: \`fontFamily.bold\`, \`fontFamily.heading.bold\`…`,
		)
	}
	return messages.map((message) => ({ file, message }))
}

function check() {
	const files = listCandidateFiles()
	const unmigrated = readUnmigrated()
	const scanned = new Set(files)
	const violations = [...unmigrated]
		.filter((file) => !scanned.has(file))
		.map((file) => ({
			file: UNMIGRATED_LIST,
			message: `lists ${file}, which no longer exists — remove the line.`,
		}))
	for (const file of files) violations.push(...fileViolations(file, unmigrated))

	if (violations.length === 0) {
		console.log(`check-field-design-system: OK (${files.length} files scanned)`)
		return
	}

	for (const v of violations) {
		console.error(`${v.file}\n  ${v.message}\n`)
	}
	console.error(
		'apps/field/src stays on the design system: no raw react-native Text/TextInput\n' +
			'import, no hardcoded color literal, no text under 12 px, no fontWeight, no static light colors\n' +
			'outside scripts/field-theme-unmigrated.txt. A genuine exception to\n' +
			"the first two goes in scripts/check-field-design-system.mjs's own exception\n" +
			'list with a one-line reason.',
	)
	process.exitCode = 1
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) check()
