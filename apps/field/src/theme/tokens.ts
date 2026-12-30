import {
	amber,
	blue,
	oklchToHex,
	primary,
	red,
	semanticDark,
	semanticLight,
	warm,
} from '@faufil/design-tokens'

export type ColorScheme = 'light' | 'dark'

// App Terrain's own color roles, on top of the semantic tokens shared with
// App Coordination. Each one replaces a raw `palette` step a component used to pick
// by hand, so it can carry a dark value. The light value is exactly the step it
// replaces: switching a component to these tokens changes nothing on screen in light.
const fieldLight = {
	// Strong green text or icon, and the pale green behind it (avatar, tinted rows).
	primaryStrong: primary[700],
	primarySurface: primary[100],
	// Mid green fill under primaryForeground text (org initials, disabled button),
	// also the "resume" icon on warningSurface.
	primaryDeep: primary[600],
	// Brand banner of the entry screens, and the language picker that sits on it.
	brandSurface: primary[700],
	brandTrack: primary[800],
	onBrand: primary[100],
	warningText: amber[900],
	warningStrong: amber[700],
	warningSurface: amber[100],
	warningDivider: amber[300],
	dangerText: red[700],
	dangerSurface: red[100],
	// A filled danger control (banner, badge, SOS) under white text. Used instead of
	// `destructive`, whose dark value fails 4.5 under its own foreground.
	dangerFill: red[500],
	dangerFillEdge: red[700],
	// The SOS panel's head under white text: red until the server confirmed, then green.
	sosPanelFill: red[700],
	successFill: primary[600],
	// Icon in a neutral tinted square (on `muted`), and a discreet standalone icon.
	neutralStrong: warm[700],
	mutedIcon: warm[600],
	sheetHandle: warm[300],
	// Border of a text field, a boundary that carries meaning (3:1).
	inputBorder: warm[400],
	// Disabled filled button under primaryForeground text.
	disabledFill: warm[500],
	// Light text on a primaryDeep button (feedback, resend).
	onPrimaryDeep: primary[50],
	// Selected row of a list (server picker).
	selectedSurface: primary[50],
	// Organization invitation badge, next to the neutral Operation one.
	infoText: blue[700],
	infoSurface: blue[100],
	// Your own name in a green-tinted roster row, and a selected chip's label.
	primaryInk: primary[800],
	// Secondary line of a roster row, a step darker than mutedForeground.
	mutedText: warm[600],
	// Dark veil behind the SOS hold, the SOS button's shadow and a photo (full-screen viewer,
	// "+3" tile): dark in both themes.
	scrim: warm[900],
	// Messages. The own bubble stays green with light text in both schemes, so the
	// translucent white pill of MessageBubbleGroup keeps reading on it.
	selfBubble: primary[500],
	onSelfBubble: semanticLight.primaryForeground,
	// Quote and queued photo inside the own bubble, then its PDF row and dashed edge.
	selfBubbleInset: primary[700],
	selfBubbleFile: primary[600],
	selfBubbleEdge: primary[200],
	// Text on a photo's scrim.
	onScrim: semanticLight.primaryForeground,
	// Icon on a send channel's own color (design-tokens `sendChannelColors`), both themes.
	onSendChannel: semanticLight.primaryForeground,
	// Icon and label of a tool control (attach, jump to latest), and the remove badge
	// filled with it.
	strongIcon: warm[800],
	onStrongIcon: semanticLight.primaryForeground,
	// Text field and file tile of the composer.
	inputSurface: warm[50],
	// Avatar of another member.
	avatarSurface: warm[200],
	// Text action on a surface: « Répondre », « Réessayer ».
	actionText: primary[600],
	// Map. Empty part of a progress bar (offline map download).
	progressTrack: warm[200],
	// Cards floating over the map, see-through so the map stays visible: the destination
	// card, then the navigation banner a touch more opaque.
	floatingCard: 'oklch(1 0 0 / 0.9)',
	floatingBanner: 'oklch(1 0 0 / 0.92)',
	// Veil under the status bar, so the clock stays readable over the map.
	statusBarVeil: 'oklch(1 0 0 / 0.72)',
} as const

type FieldTokenName = keyof typeof fieldLight

const fieldDark: Record<FieldTokenName, string> = {
	primaryStrong: primary[300],
	primarySurface: 'oklch(0.30 0.05 134.9)',
	primaryDeep: primary[400],
	brandSurface: primary[800],
	brandTrack: primary[900],
	onBrand: primary[100],
	warningText: amber[300],
	warningStrong: amber[300],
	warningSurface: 'oklch(0.30 0.05 70)',
	warningDivider: amber[700],
	dangerText: 'oklch(0.80 0.10 22)',
	dangerSurface: 'oklch(0.30 0.07 25)',
	dangerFill: red[500],
	dangerFillEdge: red[700],
	sosPanelFill: red[700],
	successFill: primary[700],
	neutralStrong: warm[200],
	mutedIcon: warm[300],
	sheetHandle: warm[600],
	inputBorder: warm[500],
	disabledFill: warm[300],
	onPrimaryDeep: 'oklch(0.15 0.02 134.9)',
	selectedSurface: 'oklch(0.26 0.04 134.9)',
	infoText: blue[300],
	infoSurface: 'oklch(0.30 0.06 240)',
	primaryInk: primary[200],
	mutedText: warm[300],
	scrim: warm[900],
	selfBubble: primary[700],
	onSelfBubble: semanticLight.primaryForeground,
	selfBubbleInset: primary[800],
	selfBubbleFile: primary[800],
	selfBubbleEdge: primary[300],
	onScrim: semanticLight.primaryForeground,
	onSendChannel: semanticLight.primaryForeground,
	strongIcon: warm[100],
	onStrongIcon: warm[900],
	inputSurface: semanticDark.card,
	avatarSurface: 'oklch(0.32 0.01 55)',
	actionText: primary[300],
	progressTrack: 'oklch(0.32 0.01 55)',
	// The dark card at the same opacity as in light.
	floatingCard: 'oklch(0.22 0.009 55 / 0.9)',
	floatingBanner: 'oklch(0.22 0.009 55 / 0.92)',
	statusBarVeil: 'oklch(0.22 0.009 55 / 0.72)',
}

export type ThemeColors = Record<keyof typeof semanticLight | FieldTokenName, string>

// Authored in oklch, like the shared tokens; React Native only reads hex.
function toHex(tokens: ThemeColors): ThemeColors {
	return Object.fromEntries(
		Object.entries(tokens).map(([name, value]) => [name, oklchToHex(value)]),
	) as ThemeColors
}

/** Hex colors React Native renders, per scheme: shared semantic tokens plus App Terrain's own. */
export const themeColors: Record<ColorScheme, ThemeColors> = {
	light: toHex({ ...semanticLight, ...fieldLight }),
	dark: toHex({ ...semanticDark, ...fieldDark }),
}
