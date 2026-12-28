import { Truck } from 'lucide-react-native'
import { View } from 'react-native'
import { ICON_COMPONENTS } from '../lib/icons'
import { themedStyles, useTheme } from '../theme'
import type { AvailableAsset } from './AvailableAssetRow'

// A Moyen's Type icon in its round grey badge (maquettes 04, 05).
export function AssetTypeIcon({ icon }: { icon: AvailableAsset['assetTypeIcon'] }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const Icon = ICON_COMPONENTS[icon] ?? Truck
	return (
		<View style={styles.circle}>
			<Icon size={20} color={colors.primaryStrong} />
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	circle: {
		width: 40,
		height: 40,
		borderRadius: 20,
		backgroundColor: colors.muted,
		alignItems: 'center',
		justifyContent: 'center',
	},
}))
