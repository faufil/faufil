import type { LucideIcon } from 'lucide-react-native'
import { Ellipsis, X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
	ActivityIndicator,
	type StyleProp,
	StyleSheet,
	TouchableOpacity,
	View,
	type ViewStyle,
} from 'react-native'

import { focusElement } from '../lib/accessibility-focus'
import { type ThemeColors, fontFamily, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// Once the sheet has started to slide in, so the screen reader isn't sent to a node
// that is still off screen.
const TITLE_FOCUS_DELAY_MS = 250

// The heading of a map sheet. The screen reader goes there as soon as it shows,
// whether the sheet just opened or swapped to a confirmation. Outfit, a name in Lato.
type SheetTitleProps = { children: string; testID?: string; isName?: boolean }
export function SheetTitle({ children, testID, isName = false }: SheetTitleProps) {
	const styles = useStyles()
	const ref = useRef(null)
	useEffect(() => {
		const timer = setTimeout(() => focusElement(ref), TITLE_FOCUS_DELAY_MS)
		return () => clearTimeout(timer)
	}, [])
	const style = isName ? [styles.title, styles.nameTitle] : styles.title
	return (
		<Text ref={ref} style={style} accessibilityRole="header" testID={testID}>
			{children}
		</Text>
	)
}

interface HeaderProps {
	icon: ReactNode
	iconColor: string
	title: string
	// « En route · 1,2 km · 4 min », « Disponible · 350 m »…
	status?: string | null
	detail?: string | null
	onClose: () => void
	// The ⋯ button, only when there is something to put in its menu.
	onMenu?: () => void
}

// The head every map sheet shares (planches 12, 14, 23): the round icon, the name,
// a status line and a detail line, then ⋯ and the close button.
export function SheetHeader({
	icon,
	iconColor,
	title,
	status,
	detail,
	onClose,
	onMenu,
}: HeaderProps) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.header}>
			<View style={[styles.iconCircle, { backgroundColor: iconColor }]}>{icon}</View>
			<View style={styles.headerText}>
				<SheetTitle isName>{title}</SheetTitle>
				{status ? <Text style={styles.status}>{status}</Text> : null}
				{detail ? (
					<Text style={styles.detail} numberOfLines={1}>
						{detail}
					</Text>
				) : null}
			</View>
			<View style={styles.headerButtons}>
				{onMenu && (
					<TouchableOpacity
						style={styles.iconButton}
						onPress={onMenu}
						accessibilityRole="button"
						accessibilityLabel={t('field.mapSheet.menu')}
						testID="map-sheet-menu"
					>
						<Ellipsis size={22} color={colors.foreground} />
					</TouchableOpacity>
				)}
				<TouchableOpacity
					style={styles.iconButton}
					onPress={onClose}
					accessibilityRole="button"
					accessibilityLabel={t('common.close')}
					testID="map-sheet-close"
				>
					<X size={22} color={colors.foreground} />
				</TouchableOpacity>
			</View>
		</View>
	)
}

type Variant = 'primary' | 'secondary' | 'danger' | 'link'

interface ButtonProps {
	label: string
	onPress: () => void
	variant: Variant
	icon?: LucideIcon
	submitting?: boolean
	disabled?: boolean
	style?: StyleProp<ViewStyle>
	testID?: string
}

const variantText = (colors: ThemeColors): Record<Variant, string> => ({
	primary: colors.primaryForeground,
	secondary: colors.foreground,
	danger: colors.destructiveForeground,
	link: colors.dangerText,
})

// The buttons of the map sheets: green for the action, light grey without a
// border for the other one (a design choice), red to destroy, red text to undo.
export function SheetButton({
	label,
	onPress,
	variant,
	icon: Icon,
	submitting = false,
	disabled = false,
	style,
	testID,
}: ButtonProps) {
	const styles = useStyles()
	const color = variantText(useTheme().colors)[variant]
	const inactive = submitting || disabled
	return (
		<TouchableOpacity
			style={[styles.button, styles[variant], style]}
			onPress={onPress}
			disabled={inactive}
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={{ disabled: inactive, busy: submitting }}
			testID={testID}
		>
			{submitting ? (
				<ActivityIndicator color={color} />
			) : (
				<>
					{Icon && <Icon size={20} color={color} />}
					<Text style={[styles.buttonText, variant === 'link' && styles.linkText, { color }]}>
						{label}
					</Text>
				</>
			)}
		</TouchableOpacity>
	)
}

interface ConfirmProps {
	title: string
	message?: string
	confirmLabel: string
	confirmVariant: 'primary' | 'danger'
	confirmIcon?: LucideIcon
	cancelLabel: string
	submitting?: boolean
	feedback?: string | null
	onConfirm: () => void
	onCancel: () => void
}

// Every confirmation of the map (planches 13 and 24): a question, one line on what
// follows, the action, then the way back.
export function SheetConfirm({
	title,
	message,
	confirmLabel,
	confirmVariant,
	confirmIcon,
	cancelLabel,
	submitting = false,
	feedback,
	onConfirm,
	onCancel,
}: ConfirmProps) {
	const styles = useStyles()
	return (
		<>
			<View style={styles.confirmText}>
				<SheetTitle>{title}</SheetTitle>
				{message ? <Text style={styles.message}>{message}</Text> : null}
			</View>
			{feedback ? (
				<Text style={styles.message} accessibilityLiveRegion="polite">
					{feedback}
				</Text>
			) : null}
			<SheetButton
				label={confirmLabel}
				variant={confirmVariant}
				icon={confirmIcon}
				submitting={submitting}
				onPress={onConfirm}
				testID="map-sheet-confirm"
			/>
			<SheetButton
				label={cancelLabel}
				variant="secondary"
				disabled={submitting}
				onPress={onCancel}
				testID="map-sheet-cancel"
			/>
		</>
	)
}

export const sheetStyles = StyleSheet.create({
	row: { flexDirection: 'row', gap: 10 },
	rowItem: { flex: 1 },
})

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: 19,
		lineHeight: 24,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
	},
	nameTitle: { fontFamily: fontFamily.semibold },
	header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
	iconCircle: {
		width: 44,
		height: 44,
		borderRadius: 22,
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerText: { flex: 1, minWidth: 0, gap: 1 },
	status: {
		fontSize: 14,
		fontFamily: fontFamily.medium,
		color: colors.warningText,
	},
	detail: { fontSize: 14, color: colors.mutedText },
	headerButtons: { flexDirection: 'row', marginRight: -8 },
	iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
	button: {
		minHeight: 52,
		paddingHorizontal: 12,
		borderRadius: 12,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
	},
	primary: { backgroundColor: colors.primary },
	secondary: { backgroundColor: colors.muted },
	danger: { backgroundColor: colors.dangerFill },
	link: { minHeight: 44 },
	buttonText: {
		fontSize: 16,
		fontFamily: fontFamily.semibold,
		textAlign: 'center',
		flexShrink: 1,
	},
	linkText: { fontSize: 15 },
	confirmText: { gap: 4 },
	message: { fontSize: 15, color: colors.mutedText },
}))
