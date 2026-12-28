import { useTranslation } from 'react-i18next'
import { ActivityIndicator } from 'react-native'
import { fontSize, spacing, themedStyles, useTheme } from '../theme'
import { type AvailableAsset, AvailableAssetRow } from './AvailableAssetRow'
import { SheetTitleBar } from './SheetTitleBar'
import { Text } from './Text'

// The list step of the Moyen sheet (maquettes 04, 08).
export function AvailableAssetListStep(props: {
	mode: 'change' | 'choose'
	assets: AvailableAsset[]
	isPending: boolean
	emptyText: string | null
	onSelect: (asset: AvailableAsset) => void
	onClose: () => void
}) {
	const { mode, isPending, emptyText } = props
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const copy = mode === 'choose' ? 'field.chooseAsset' : 'field.changeAsset'
	return (
		<>
			<SheetTitleBar title={t(`${copy}.title`)} onClose={props.onClose} />
			{mode === 'change' && <Text style={styles.subtitle}>{t('field.changeAsset.subtitle')}</Text>}
			{isPending ? (
				<ActivityIndicator color={colors.primary} style={styles.loading} />
			) : emptyText ? (
				<Text style={styles.empty}>{emptyText}</Text>
			) : (
				// A plain `.map()`, not a `FlatList` nested in BottomSheet's ScrollView.
				props.assets.map((asset) => (
					<AvailableAssetRow
						key={asset.id}
						asset={asset}
						accessibilityLabel={t(`${copy}.selectA11y`, { name: asset.name })}
						onSelect={() => props.onSelect(asset)}
					/>
				))
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	subtitle: { fontSize: fontSize.sm, color: colors.mutedForeground, marginBottom: spacing[2] },
	loading: { marginVertical: spacing[6] },
	empty: { color: colors.mutedForeground, paddingVertical: spacing[4] },
}))
