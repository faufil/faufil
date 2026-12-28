import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import { ActivityIndicator, TouchableOpacity } from 'react-native'
import { Text } from './Text'

interface Props {
	label: string
	onPress: () => void
	// Transient: this button's own action is currently in flight. The button's
	// background never changes for this — only the label swaps for a spinner
	// (a changed background reads as "forbidden" rather than "working",
	// and was the exact WCAG-contrast trap already fixed once elsewhere —
	// see JoinOperationScreen's own comment on the same call).
	submitting?: boolean
	// Durable: the action isn't available right now for a reason that isn't "in
	// flight" — missing permission, wrong state. Gets its own dimmed treatment
	// via `disabledStyle`, so it never looks like the transient case above.
	disabled?: boolean
	style: StyleProp<ViewStyle>
	disabledStyle?: StyleProp<ViewStyle>
	textStyle: StyleProp<TextStyle>
	// The `ActivityIndicator`'s color — always the button's own foreground, so
	// it reads as "this same button is working" rather than a generic spinner.
	indicatorColor: string
	accessibilityLabel?: string
}

// The one shared "action en cours" button in apps/field/src. Five call
// sites (PoiDestinationSheet's three, ChangeAssetSheet's "Demander",
// StatusDrawer's "Confirmer") plus JoinOperationScreen and CreatePoiFlowSheet's
// own submit render through this, instead of each carrying its own copy of the
// disabled-button treatment (or, worse, none at all — the five sites this ticket
// was filed against showed no feedback whatsoever while their action was
// in flight).
export function SubmitButton({
	label,
	onPress,
	submitting = false,
	disabled = false,
	style,
	disabledStyle,
	textStyle,
	indicatorColor,
	accessibilityLabel,
}: Props) {
	const inactive = submitting || disabled

	return (
		<TouchableOpacity
			style={[style, disabled && !submitting && disabledStyle]}
			disabled={inactive}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ disabled: inactive, busy: submitting }}
			accessibilityLabel={accessibilityLabel ?? label}
		>
			{submitting ? (
				<ActivityIndicator color={indicatorColor} />
			) : (
				<Text style={textStyle}>{label}</Text>
			)}
		</TouchableOpacity>
	)
}
