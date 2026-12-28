import type { ReactElement } from 'react'
import { StyleSheet } from 'react-native'
import type { ReactTestInstance } from 'react-test-renderer'

import { ThemeProvider } from './ThemeProvider'
import { type ColorScheme, themeColors } from './tokens'

// Shared by the dark-theme tests of the screens moved to `themedStyles`.

/** Wraps a test tree in the given theme; `undefined` keeps it as it was (light). */
export function withScheme(scheme: ColorScheme | undefined, tree: ReactElement): ReactElement {
	return scheme ? <ThemeProvider scheme={scheme}>{tree}</ThemeProvider> : tree
}

const COLOR_STYLE_KEYS = [
	'backgroundColor',
	'color',
	'borderColor',
	'borderTopColor',
	'borderBottomColor',
] as const
const COLOR_PROPS = ['color', 'placeholderTextColor', 'backgroundColor', 'textColor'] as const

const DARK = new Set(Object.values(themeColors.dark).map((value) => value.toLowerCase()))
const LIGHT_ONLY = new Set(
	Object.values(themeColors.light)
		.map((value) => value.toLowerCase())
		.filter((value) => !DARK.has(value)),
)

/**
 * Every color of the rendered tree that belongs to the light theme only: a style or a
 * prop still reading the static light colors. Empty when the tree is fully dark.
 */
export function lightOnlyColors(root: ReactTestInstance): string[] {
	const found = new Set<string>()
	const check = (value: unknown, where: string) => {
		if (typeof value === 'string' && LIGHT_ONLY.has(value.toLowerCase())) {
			found.add(`${where}: ${value}`)
		}
	}
	for (const node of root.findAll((candidate) => typeof candidate.type === 'string')) {
		const style = StyleSheet.flatten(node.props.style) ?? {}
		for (const key of COLOR_STYLE_KEYS) check(style[key], `${String(node.type)}.${key}`)
		for (const prop of COLOR_PROPS) check(node.props[prop], `${String(node.type)} ${prop}`)
	}
	for (const node of root.findAll((candidate) => typeof candidate.type !== 'string')) {
		for (const prop of COLOR_PROPS) check(node.props[prop], `<component> ${prop}`)
	}
	return [...found].sort()
}

/** The dark `background` or `card` is actually painted somewhere in the tree. */
export function paintsDarkSurface(root: ReactTestInstance): boolean {
	const surfaces = new Set([themeColors.dark.background, themeColors.dark.card])
	return root
		.findAll((candidate) => typeof candidate.type === 'string')
		.some((node) => surfaces.has(StyleSheet.flatten(node.props.style)?.backgroundColor as string))
}
