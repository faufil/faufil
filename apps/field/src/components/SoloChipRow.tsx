import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'

function useDurationLabel() {
	const { t } = useTranslation()
	return (minutes: number) =>
		minutes % 60 === 0 && minutes >= 60
			? t('field.soloOuting.hours', { count: minutes / 60 })
			: t('field.soloOuting.minutes', { count: minutes })
}

// Preset choices rather than free text: a hand in a glove picks a chip.
export function SoloChipRow({
	label,
	options,
	value,
	onChange,
	testID,
}: {
	label: string
	options: readonly number[]
	value: number
	onChange: (value: number) => void
	testID: string
}) {
	const format = useDurationLabel()
	const styles = useStyles()
	return (
		<View style={styles.group}>
			<Text style={styles.groupLabel}>{label}</Text>
			<View style={styles.chips}>
				{options.map((option) => {
					const selected = option === value
					return (
						<TouchableOpacity
							key={option}
							onPress={() => onChange(option)}
							accessibilityRole="button"
							accessibilityState={{ selected }}
							testID={`${testID}-${option}`}
							style={[styles.chip, selected && styles.chipSelected]}
						>
							<Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
								{format(option)}
							</Text>
						</TouchableOpacity>
					)
				})}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	group: { marginTop: spacing[4], gap: spacing[2] },
	groupLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.mutedForeground,
	},
	chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
	chip: {
		flex: 1,
		minHeight: 44,
		minWidth: 64,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[2],
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
	},
	chipSelected: {
		backgroundColor: colors.primarySurface,
		borderWidth: 2,
		borderColor: colors.primaryDeep,
	},
	chipLabel: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.foreground },
	chipLabelSelected: {
		color: colors.primaryInk,
		fontFamily: fontFamily.bold,
	},
}))
