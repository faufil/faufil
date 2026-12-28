import { ArrowLeft } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { spacing, useTheme } from '../theme'
import { SheetTitleBar } from './SheetTitleBar'
import { GENEROUS_HIT_SLOP } from './hit-slop'

// A step inside a Moyen sheet: back arrow, title, close (maquettes 06, 07).
export function SheetStepTitleBar(props: {
	title: string
	onBack: () => void
	onClose: () => void
}) {
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
			<TouchableOpacity
				onPress={props.onBack}
				accessibilityRole="button"
				accessibilityLabel={t('field.createAsset.back')}
				hitSlop={GENEROUS_HIT_SLOP}
				style={{ marginBottom: spacing[2] }} // level with SheetTitleBar's own margin
			>
				<ArrowLeft size={24} color={colors.foreground} />
			</TouchableOpacity>
			<View style={{ flex: 1 }}>
				<SheetTitleBar title={props.title} onClose={props.onClose} />
			</View>
		</View>
	)
}
