import { Ellipsis } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'

import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { radius, themedStyles, useTheme } from '../theme'
import { SoloOutingAnswers } from './SoloOutingAnswers'

interface Props {
	solo: SoloOutingApi
	// « Sortie terminée ? » is asked: answer it with « Terminer » or « Continuer ».
	endAsked: boolean
	due: boolean
	onOpenOptions: () => void
}

// The actions on the Sortie en solo card: the answers, then the rest behind « ⋯ ».
export function SoloOutingActions({ solo, endAsked, due, onOpenOptions }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<>
			<SoloOutingAnswers solo={solo} endAsked={endAsked} />
			<TouchableOpacity
				onPress={onOpenOptions}
				accessibilityRole="button"
				accessibilityLabel={t('field.soloOuting.options')}
				testID="solo-options"
				style={[styles.more, due && styles.moreDue]}
			>
				<Ellipsis size={20} color={colors.foreground} />
			</TouchableOpacity>
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	more: {
		width: 44,
		height: 44,
		alignItems: 'center',
		justifyContent: 'center',
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.card,
	},
	moreDue: { borderColor: colors.warningDivider },
}))
