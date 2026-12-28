import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
	checkThemeMigration,
	findFontWeight,
	findSmallFontSize,
	findStaticThemeImport,
} from './check-field-design-system.mjs'

test('refuses a literal fontSize under 12, decimal included', () => {
	assert.equal(findSmallFontSize('const s = { pdfName: { fontSize: 10, color } }'), '10')
	assert.equal(findSmallFontSize('pill: {\n\tfontSize: 10.5,\n}'), '10.5')
	assert.equal(findSmallFontSize('<Text style={{ fontSize: 11 }}>'), '11')
})

test('refuses a small size in a ternary branch or a fontSize prop', () => {
	assert.equal(findSmallFontSize('fontSize: focused ? 13 : 11,'), '11')
	assert.equal(findSmallFontSize('<Icon fontSize={9} />'), '9')
})

test('refuses a same-file constant under 12', () => {
	const source = 'const LABEL_SIZE = 11.5\nconst styles = { label: { fontSize: LABEL_SIZE } }'
	assert.equal(findSmallFontSize(source), 'LABEL_SIZE (11.5)')
})

test('accepts 12 and above, tokens, constants at the floor and arithmetic', () => {
	const source = [
		'const BUBBLE_TEXT_SIZE = 14.5',
		'const TILE_SIZE = 8',
		'const styles = {',
		'\ta: { fontSize: 12 },',
		'\tb: { fontSize: fontSize.xs },',
		'\tc: { fontSize: fontSize.sm + 1 },',
		'\td: { fontSize: BUBBLE_TEXT_SIZE },',
		'\te: { fontSize: 15.5 },',
		'}',
		'<Text style={[styles.initials, { fontSize: size * 0.4 }]} />',
	].join('\n')
	assert.equal(findSmallFontSize(source), null)
})

test('ignores a small size left in a comment', () => {
	assert.equal(findSmallFontSize('// was fontSize: 10 before the fix\nfontSize: 12,'), null)
})

test('finds the static colors, palette or theme imported from theme', () => {
	assert.equal(findStaticThemeImport("import { colors, spacing } from '../theme'"), 'colors')
	assert.equal(
		findStaticThemeImport("import {\n\tfontSize,\n\tpalette,\n} from '../../theme'"),
		'palette',
	)
	assert.equal(findStaticThemeImport("import { theme as t } from './theme/index'"), 'theme')
})

test('accepts the theme hooks, and a colors import from another module', () => {
	assert.equal(
		findStaticThemeImport("import { type ThemeColors, themedStyles } from '../theme'"),
		null,
	)
	assert.equal(findStaticThemeImport("import { colors } from '../lib/poi-colors'"), null)
	assert.equal(findStaticThemeImport("// import { colors } from '../theme'"), null)
})

test('refuses static colors in a migrated file, and a listed file without them', () => {
	const file = 'apps/field/src/components/Card.tsx'
	const legacy = "import { colors } from '../theme'"
	const migrated = "import { themedStyles } from '../theme'"
	assert.match(checkThemeMigration(file, legacy, new Set()), /static `colors`/)
	assert.equal(checkThemeMigration(file, legacy, new Set([file])), null)
	assert.equal(checkThemeMigration(file, migrated, new Set()), null)
	assert.match(checkThemeMigration(file, migrated, new Set([file])), /remove it from/)
	assert.equal(checkThemeMigration('apps/field/src/theme/index.ts', legacy, new Set()), null)
})

test('refuses a fontWeight style, the face sets the weight', () => {
	assert.equal(findFontWeight("title: { fontWeight: '600', fontFamily: fontFamily.bold }"), "'600'")
	assert.equal(findFontWeight('label: {\n\tfontWeight: fontWeight.bold,\n}'), 'fontWeight.bold')
	assert.equal(findFontWeight("<Text style={{ fontWeight: 'bold' }}>"), "'bold'")
})

test('accepts a fontWeight mentioned in a comment only', () => {
	assert.equal(findFontWeight('// never set `fontWeight: 700` here\nconst a = 1'), null)
})
