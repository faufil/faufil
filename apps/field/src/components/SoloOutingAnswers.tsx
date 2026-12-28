import { Check, Flag } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { CappedText } from './SoloOutingTextCap'

interface Props {
	solo: SoloOutingApi
	// « Sortie terminée ? » is asked: answer it with « Terminer » or « Continuer ».
	endAsked: boolean
	// Keeps the test ids apart when the card and the row above the Messages field both show.
	testIDSuffix?: string
}

// The answers to a due question, on the Sortie en solo card and above the Messages field.
// « Continuer » is a Check-in, like « Tout va bien ».
export function SoloOutingAnswers({ solo, endAsked, testIDSuffix = '' }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			{endAsked && (
				<TouchableOpacity
					onPress={() => void solo.end()}
					accessibilityRole="button"
					testID={`solo-end-now${testIDSuffix}`}
					style={styles.primary}
				>
					<Flag size={16} color={colors.primaryForeground} />
					<CappedText style={styles.primaryLabel}>{t('field.soloOuting.endNow')}</CappedText>
				</TouchableOpacity>
			)}
			<TouchableOpacity
				onPress={() => void solo.checkIn()}
				accessibilityRole="button"
				testID={`${endAsked ? 'solo-continue' : 'solo-check-in'}${testIDSuffix}`}
				style={endAsked ? styles.secondary : styles.primary}
			>
				{endAsked ? (
					<CappedText style={styles.secondaryLabel}>{t('field.soloOuting.continue')}</CappedText>
				) : (
					<>
						<Check size={16} color={colors.primaryForeground} />
						<CappedText style={styles.primaryLabel}>{t('field.soloOuting.allGood')}</CappedText>
					</>
				)}
			</TouchableOpacity>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	primary: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[1],
		minHeight: 44,
		paddingHorizontal: spacing[3],
		borderRadius: radius.md,
		backgroundColor: colors.primary,
	},
	primaryLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
	secondary: {
		justifyContent: 'center',
		minHeight: 44,
		paddingHorizontal: spacing[3],
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.warningDivider,
		backgroundColor: colors.card,
	},
	secondaryLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
}))
