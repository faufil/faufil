import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { crewSummary } from '../lib/choose-asset'
import { fontSize, spacing, themedStyles } from '../theme'
import { AssetTypeIcon } from './AssetTypeIcon'
import type { AvailableAsset } from './AvailableAssetRow'
import { Text } from './Text'

// The line under « Rejoindre VTT 2 ? » (maquette 05): the Type's icon, then
// « VTT, avec Inès », or the Type alone when nobody is on board yet.
export function AssetTypeSummary({ asset }: { asset: AvailableAsset }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const crew = crewSummary(asset.crewNames)
	return (
		<View style={styles.summary}>
			<AssetTypeIcon icon={asset.assetTypeIcon} />
			<Text style={styles.text}>
				{crew
					? t('field.chooseAsset.typeWithCrew', { type: asset.assetTypeName, crew })
					: asset.assetTypeName}
			</Text>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	summary: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		marginVertical: spacing[2],
	},
	text: { flex: 1, fontSize: fontSize.base, color: colors.foreground },
}))
