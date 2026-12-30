import { contrastRatio, toHexPalette, toHexSemantic } from '@faufil/design-tokens'

import { type ColorScheme, type ThemeColors, themeColors } from './tokens'

const palette = toHexPalette()

describe('App Terrain color tokens, light', () => {
	it('keeps every shared semantic token as it was', () => {
		expect(themeColors.light).toMatchObject(toHexSemantic().light)
	})

	// Each token replaces one raw palette step: in light it must render that same step.
	it.each<[keyof ThemeColors, string]>([
		['primaryStrong', palette.primary[700]],
		['primarySurface', palette.primary[100]],
		['primaryDeep', palette.primary[600]],
		['brandSurface', palette.primary[700]],
		['brandTrack', palette.primary[800]],
		['onBrand', palette.primary[100]],
		['warningText', palette.amber[900]],
		['warningStrong', palette.amber[700]],
		['warningSurface', palette.amber[100]],
		['warningDivider', palette.amber[300]],
		['dangerText', palette.red[700]],
		['dangerSurface', palette.red[100]],
		['dangerFill', palette.red[500]],
		['dangerFillEdge', palette.red[700]],
		['sosPanelFill', palette.red[700]],
		['successFill', palette.primary[600]],
		['neutralStrong', palette.warm[700]],
		['mutedIcon', palette.warm[600]],
		['sheetHandle', palette.warm[300]],
		['inputBorder', palette.warm[400]],
		['disabledFill', palette.warm[500]],
		['onPrimaryDeep', palette.primary[50]],
		['selectedSurface', palette.primary[50]],
		['infoText', palette.blue[700]],
		['infoSurface', palette.blue[100]],
		['primaryInk', palette.primary[800]],
		['mutedText', palette.warm[600]],
		['scrim', palette.warm[900]],
		['selfBubble', palette.primary[500]],
		['onSelfBubble', themeColors.light.primaryForeground],
		['selfBubbleInset', palette.primary[700]],
		['selfBubbleFile', palette.primary[600]],
		['selfBubbleEdge', palette.primary[200]],
		['onScrim', themeColors.light.primaryForeground],
		['onSendChannel', themeColors.light.primaryForeground],
		['strongIcon', palette.warm[800]],
		['onStrongIcon', themeColors.light.primaryForeground],
		['inputSurface', palette.warm[50]],
		['avatarSurface', palette.warm[200]],
		['actionText', palette.primary[600]],
		['progressTrack', palette.warm[200]],
	])('%s is the palette step it replaces', (token, step) => {
		expect(themeColors.light[token]).toBe(step)
	})

	// The cards floating over the map were white at 90 and 92 % opacity.
	it.each<[keyof ThemeColors, string]>([
		['floatingCard', '#ffffffe6'],
		['floatingBanner', '#ffffffeb'],
		['statusBarVeil', '#ffffffb8'],
	])('%s keeps its see-through white', (token, value) => {
		expect(themeColors.light[token]).toBe(value)
	})

	it('gives a dark value to every token', () => {
		expect(Object.keys(themeColors.dark).sort()).toEqual(Object.keys(themeColors.light).sort())
	})
})

const TEXT = 4.5
const NON_TEXT = 3

// [foreground, background, threshold]: text pairs need 4.5, an icon or a border that
// carries meaning needs 3 (WCAG 1.4.3 and 1.4.11).
const PAIRS: Array<[keyof ThemeColors, keyof ThemeColors, number]> = [
	['foreground', 'background', TEXT],
	['foreground', 'card', TEXT],
	['cardForeground', 'card', TEXT],
	['mutedForeground', 'card', TEXT],
	['mutedForeground', 'background', TEXT],
	['mutedForeground', 'muted', TEXT],
	// HelpTip's tooltip: background-colored text on a foreground bubble.
	['background', 'foreground', TEXT],
	['primary', 'card', TEXT],
	['primaryForeground', 'primary', TEXT],
	['primaryStrong', 'primarySurface', TEXT],
	['primaryStrong', 'card', TEXT],
	['primaryForeground', 'primaryDeep', TEXT],
	['onBrand', 'brandTrack', TEXT],
	['brandTrack', 'onBrand', TEXT],
	['warningText', 'warningSurface', TEXT],
	['warningSurface', 'warningText', TEXT],
	['dangerText', 'dangerSurface', TEXT],
	['dangerText', 'card', TEXT],
	['destructiveForeground', 'dangerFill', TEXT],
	['destructiveForeground', 'sosPanelFill', TEXT],
	['destructiveForeground', 'successFill', TEXT],
	['warningStrong', 'warningSurface', NON_TEXT],
	['primaryDeep', 'warningSurface', NON_TEXT],
	['neutralStrong', 'muted', NON_TEXT],
	['mutedIcon', 'background', NON_TEXT],
	['mutedIcon', 'card', NON_TEXT],
	// Entry screens, Plus tab and operation picker.
	['inputBorder', 'background', NON_TEXT],
	['inputBorder', 'card', NON_TEXT],
	['primaryForeground', 'disabledFill', TEXT],
	['onPrimaryDeep', 'primaryDeep', TEXT],
	['foreground', 'selectedSurface', TEXT],
	['mutedForeground', 'selectedSurface', TEXT],
	['infoText', 'infoSurface', TEXT],
	['neutralStrong', 'muted', TEXT],
	['primaryStrong', 'background', TEXT],
	['warningStrong', 'card', TEXT],
	['warningStrong', 'background', TEXT],
	['dangerText', 'background', TEXT],
	['warningForeground', 'warning', TEXT],
	// Moi tab, Alertes, SOS and Sortie en solo.
	['primaryInk', 'primarySurface', TEXT],
	['mutedText', 'primarySurface', TEXT],
	['mutedText', 'card', TEXT],
	['mutedForeground', 'primarySurface', TEXT],
	['primaryStrong', 'muted', NON_TEXT],
	['warningText', 'card', TEXT],
	['warningStrong', 'card', NON_TEXT],
	['primary', 'primarySurface', NON_TEXT],
	['destructiveForeground', 'scrim', TEXT],
	// Messages.
	['onSelfBubble', 'selfBubble', TEXT],
	['onSelfBubble', 'selfBubbleInset', TEXT],
	['onSelfBubble', 'selfBubbleFile', TEXT],
	['selfBubbleEdge', 'selfBubble', NON_TEXT],
	['onScrim', 'scrim', TEXT],
	['strongIcon', 'card', TEXT],
	['strongIcon', 'background', NON_TEXT],
	['strongIcon', 'muted', NON_TEXT],
	['onStrongIcon', 'strongIcon', NON_TEXT],
	['foreground', 'inputSurface', TEXT],
	['mutedForeground', 'inputSurface', TEXT],
	['neutralStrong', 'inputSurface', TEXT],
	['inputBorder', 'inputSurface', NON_TEXT],
	['neutralStrong', 'avatarSurface', TEXT],
	['neutralStrong', 'background', TEXT],
	['primaryDeep', 'muted', NON_TEXT],
	['actionText', 'card', TEXT],
	['actionText', 'background', TEXT],
	['actionText', 'muted', TEXT],
	['actionText', 'inputSurface', TEXT],
	['destructive', 'card', TEXT],
	['primary', 'muted', NON_TEXT],
	// Map. A floating card is read as if opaque: the map under it is unknown.
	['foreground', 'floatingCard', TEXT],
	['foreground', 'floatingBanner', TEXT],
	['warningText', 'floatingCard', TEXT],
	['warningText', 'floatingBanner', TEXT],
	['mutedForeground', 'floatingCard', NON_TEXT],
	['foreground', 'statusBarVeil', TEXT],
	['foreground', 'muted', TEXT],
	['actionText', 'primarySurface', NON_TEXT],
	['primary', 'progressTrack', NON_TEXT],
]

describe.each<ColorScheme>(['light', 'dark'])('App Terrain contrast, %s', (scheme) => {
	const colors = themeColors[scheme]
	it.each(PAIRS)('%s on %s reaches %d', (fg, bg, threshold) => {
		expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(threshold)
	})
})

// The organization pill of an own message is light text on a 22% white overlay of the
// bubble (MessageBubbleGroup). Light keeps its earlier tuning on primary-500 (3.5:1); dark
// must not do worse than text needs.
function overlayWhite(hex: string, alpha: number): string {
	const channel = (start: number) =>
		Math.round(Number.parseInt(hex.slice(start, start + 2), 16) * (1 - alpha) + 255 * alpha)
	return `#${[1, 3, 5].map((start) => channel(start).toString(16).padStart(2, '0')).join('')}`
}

it('keeps the organization pill readable on the dark own bubble', () => {
	const dark = themeColors.dark
	expect(
		contrastRatio(dark.onSelfBubble, overlayWhite(dark.selfBubble, 0.22)),
	).toBeGreaterThanOrEqual(TEXT)
})
