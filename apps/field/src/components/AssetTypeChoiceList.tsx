import { Check } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import type { RouterOutputs } from '../lib/trpc'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { AssetTypeIcon } from './AssetTypeIcon'
import { Text } from './Text'

export type AssetTypeChoice = RouterOutputs['assetType']['list'][number]

// The Types of the Operation, for « Créer mon moyen » (maquette 07). The
// chosen one is in bold, with a check.
export function AssetTypeChoiceList(props: {
	types: AssetTypeChoice[]
	selectedId: string | null
	onSelect: (id: string) => void
}) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return props.types.map((type) => {
		const selected = type.id === props.selectedId
		return (
			<TouchableOpacity
				key={type.id}
				style={styles.row}
				onPress={() => props.onSelect(type.id)}
				accessibilityRole="button"
				accessibilityLabel={t('field.createAsset.chooseTypeA11y', { name: type.name })}
				accessibilityState={{ selected }}
			>
				<AssetTypeIcon icon={type.icon} />
				<Text style={[styles.name, selected && styles.selected]}>{type.name}</Text>
				{selected && <Check size={24} color={colors.primary} />}
			</TouchableOpacity>
		)
	})
}

const useStyles = themedStyles((colors) => ({
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		paddingVertical: spacing[3],
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
	},
	name: { flex: 1, fontSize: fontSize.base, color: colors.foreground },
	selected: { fontFamily: fontFamily.semibold },
}))
