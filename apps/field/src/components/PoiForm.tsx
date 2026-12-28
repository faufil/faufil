import type { IconName } from '@faufil/domain'
import type { LucideIcon } from 'lucide-react-native'
import { MapPin } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Switch, TouchableOpacity, View } from 'react-native'

import { resolveIconColor } from '../lib/contrast-color'
import { ICON_COMPONENTS } from '../lib/icons'
import { fontFamily, radius, themedStyles, useTheme } from '../theme'
import { HelpTip, useHelpTip } from './HelpTip'
import { SheetButton, SheetTitle, sheetStyles } from './MapSheetParts'
import { Text, TextInput } from './Text'

interface Props {
	title: string
	poiType: { name: string; color: string; icon: IconName }
	name: string
	dangerous: boolean
	submitLabel: string
	submitIcon?: LucideIcon
	submitting: boolean
	submitDisabled?: boolean
	feedback?: string | null
	onChangeName: (name: string) => void
	onChangeDangerous: (dangerous: boolean) => void
	onChangeType: () => void
	onSubmit: () => void
	onCancel: () => void
}

// « Nouveau POI » and « Modifier le POI » are one form (planche 20): the type
// with « Changer de type », the name, « Dangereux » with its « ? », then Annuler and the
// action. The danger value comes from the type; the caller decides when.
export function PoiForm({
	title,
	poiType,
	name,
	dangerous,
	submitLabel,
	submitIcon,
	submitting,
	submitDisabled = false,
	feedback,
	onChangeName,
	onChangeDangerous,
	onChangeType,
	onSubmit,
	onCancel,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const help = useHelpTip()
	// An unrecognized icon key (down-level app version) must fall back, not crash.
	const Icon = ICON_COMPONENTS[poiType.icon] ?? MapPin

	return (
		<View style={styles.form} {...help.containerProps}>
			<View style={styles.header}>
				<View style={[styles.iconCircle, { backgroundColor: poiType.color }]}>
					<Icon size={22} color={resolveIconColor(poiType.color)} />
				</View>
				<View style={styles.headerText}>
					<SheetTitle>{title}</SheetTitle>
					<Text style={styles.typeName}>{poiType.name}</Text>
				</View>
				<TouchableOpacity
					style={styles.changeType}
					onPress={onChangeType}
					accessibilityRole="button"
					accessibilityLabel={t('field.poiForm.changeType')}
				>
					<Text style={styles.changeTypeText}>{t('field.poiForm.changeType')}</Text>
				</TouchableOpacity>
			</View>

			<View style={styles.field}>
				<Text style={styles.label}>{t('field.poiForm.name')}</Text>
				<TextInput
					style={styles.input}
					value={name}
					onChangeText={onChangeName}
					accessibilityLabel={t('field.poiForm.name')}
					placeholder={poiType.name}
					placeholderTextColor={colors.mutedForeground}
				/>
			</View>

			<View style={styles.dangerRow}>
				<Text style={styles.dangerLabel}>{t('field.poiForm.dangerous')}</Text>
				<HelpTip
					label={t('field.poiForm.dangerHelpLabel')}
					text={t('field.poiForm.dangerHelp')}
					open={help.open}
					onToggle={help.toggle}
				/>
				<View style={styles.spacer} />
				<Switch
					value={dangerous}
					onValueChange={onChangeDangerous}
					accessibilityLabel={t('field.poiForm.dangerous')}
				/>
			</View>

			{feedback ? (
				<Text style={styles.feedback} accessibilityLiveRegion="polite">
					{feedback}
				</Text>
			) : null}

			<View style={sheetStyles.row}>
				<SheetButton
					label={t('common.cancel')}
					variant="secondary"
					onPress={onCancel}
					disabled={submitting}
					style={sheetStyles.rowItem}
					testID="poi-form-cancel"
				/>
				<SheetButton
					label={submitLabel}
					variant="primary"
					icon={submitIcon}
					submitting={submitting}
					disabled={submitDisabled}
					onPress={onSubmit}
					style={sheetStyles.rowItem}
					testID="poi-form-submit"
				/>
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	form: { gap: 18 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
	iconCircle: {
		width: 44,
		height: 44,
		borderRadius: 22,
		alignItems: 'center',
		justifyContent: 'center',
	},
	headerText: { flex: 1, minWidth: 0 },
	typeName: { fontSize: 14, color: colors.mutedText },
	changeType: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
	changeTypeText: {
		fontSize: 15,
		fontFamily: fontFamily.semibold,
		color: colors.primary,
	},
	field: { gap: 8 },
	label: { fontSize: 14, color: colors.mutedText },
	input: {
		borderWidth: 1,
		borderColor: colors.inputBorder, // A boundary that carries meaning
		borderRadius: radius.md,
		paddingHorizontal: 14,
		minHeight: 52,
		fontSize: 16,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	dangerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
	dangerLabel: {
		fontSize: 16,
		fontFamily: fontFamily.medium,
		color: colors.foreground,
	},
	spacer: { flex: 1 },
	feedback: { fontSize: 15, color: colors.mutedText },
}))
