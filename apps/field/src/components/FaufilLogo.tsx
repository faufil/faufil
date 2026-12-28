import { faufilLogo } from '@faufil/design-tokens'
import Svg, { Path } from 'react-native-svg'

interface Props {
	/** `onPrimary` is the white version, for the green banner of the entry screens. */
	variant?: 'default' | 'onPrimary'
	height?: number
}

const [, , viewWidth, viewHeight] = faufilLogo.viewBox

// The single Faufil brand signature, shared by the entry screens (LoginScreen,
// JoinCreateAccountScreen, ForgotPasswordScreen, DisclosureScreen). It is now
// the validated logo (ball of yarn + "faufil", docs/design-refs/1717-logo-faufil/),
// drawn from its paths, instead of the word set in Outfit. Context-free like
// SplashScreen requires: no hooks, no i18n.
export function FaufilLogo({ variant = 'default', height = 40 }: Props) {
	const fills = variant === 'onPrimary' ? faufilLogo.fills.onDark : faufilLogo.fills.light
	return (
		<Svg
			width={(height * viewWidth) / viewHeight}
			height={height}
			viewBox={faufilLogo.viewBox.join(' ')}
			accessibilityRole="image"
			accessibilityLabel="Faufil"
		>
			{faufilLogo.paths.map((path, index) => (
				<Path
					key={path.d.slice(0, 24)}
					d={path.d}
					transform={path.transform}
					fill={fills[index]}
					fillRule={path.fillRule}
				/>
			))}
		</Svg>
	)
}

// The Terrain entry screens compose "Faufil Terrain"
// by pairing this wordmark with a "Terrain"-only subtitle, never "App Terrain"
// (that name stays internal-only, per the ADR's own first line). SplashScreen,
// LoginScreen and JoinCreateAccountScreen already agreed on the string by hand;
// ForgotPasswordScreen didn't, and drifted. Centralizing it here, next to the
// wordmark text it always accompanies, means the next entry screen inherits the
// right subtitle without a decision to make — same reasoning as the wordmark
// text itself. Each screen keeps its own subtitle/tagline *style* (Splash's
// differs from the three others'); only the string is shared.
export const WORDMARK_SUBTITLE = 'Terrain'
