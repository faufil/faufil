import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, type View } from 'react-native'

import { fontFamily, fontSize, themedStyles } from '../theme'
import { Text } from './Text'

// Where the button sits in the window, so the hold overlay can redraw it above its veil.
export interface SosButtonFrame {
	x: number
	y: number
	width: number
	height: number
}

interface Props {
	onPressIn: () => void
	onPressOut: () => void
	onMeasure: (frame: SosButtonFrame) => void
}

// No `onPress`: a simple tap never sends anything (`useSosHold`).
export function SosButton({ onPressIn, onPressOut, onMeasure }: Props) {
	const sosButtonStyles = useSosButtonStyles()
	const { t } = useTranslation()
	const ref = useRef<View>(null)

	// Gone mid-hold (the Operation closed, say): the finger never comes up on it, and the
	// timer must not send a SOS from a button nobody sees.
	const release = useRef(onPressOut)
	release.current = onPressOut
	useEffect(() => () => release.current(), [])

	return (
		<Pressable
			ref={ref}
			onPressIn={() => {
				ref.current?.measureInWindow((x, y, width, height) => onMeasure({ x, y, width, height }))
				onPressIn()
			}}
			onPressOut={onPressOut}
			accessibilityRole="button"
			accessibilityLabel={t('field.sos.buttonLabel')}
			accessibilityHint={t('field.sos.buttonHint')}
			testID="sos-button"
			style={sosButtonStyles.button}
		>
			<SosButtonLabel />
		</Pressable>
	)
}

export function SosButtonLabel() {
	const sosButtonStyles = useSosButtonStyles()
	const { t } = useTranslation()
	return <Text style={sosButtonStyles.label}>{t('field.sos.button')}</Text>
}

// Red in both themes: the SOS keeps its full fill.
export const useSosButtonStyles = themedStyles((colors) => ({
	button: {
		minWidth: 76,
		height: 52,
		paddingHorizontal: 16,
		borderRadius: 26,
		backgroundColor: colors.dangerFill,
		alignItems: 'center',
		justifyContent: 'center',
		elevation: 4,
		shadowColor: colors.scrim,
		shadowOpacity: 0.25,
		shadowRadius: 4,
		shadowOffset: { width: 0, height: 2 },
	},
	label: {
		color: colors.destructiveForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		letterSpacing: 1,
	},
}))
