import { ChevronRight } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { crewSummary } from '../lib/choose-asset'
import type { RouterOutputs } from '../lib/trpc'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { AssetTypeIcon } from './AssetTypeIcon'
import { Text } from './Text'

export type AvailableAsset = RouterOutputs['assignment']['listAvailableAssetsForChange'][number]

// One row of the Moyen list, shared by « Choisir un moyen » and
// « Changer de moyen » (maquette 04): the Type's icon, the name, the Type and the
// status, then the people already on board. Tapping the row opens the sheet's own
// confirmation step; the row carries no mutation state of its own.
export function AvailableAssetRow({
	asset,
	accessibilityLabel,
	onSelect,
}: {
	asset: AvailableAsset
	accessibilityLabel: string
	onSelect: () => void
}) {
	const { t } = useTranslation()
	const styles = useStyles()
	const { colors } = useTheme()
	const crew = crewSummary(asset.crewNames)
	return (
		<TouchableOpacity
			style={styles.row}
			onPress={onSelect}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
		>
			<AssetTypeIcon icon={asset.assetTypeIcon} />
			<View style={styles.info}>
				<Text style={styles.assetName}>{asset.name}</Text>
				<View style={styles.detailLine}>
					<Text style={styles.detail}>{asset.assetTypeName}</Text>
					{/* The label carries the status; the dot is decorative. */}
					<View
						style={[styles.statusDot, { backgroundColor: asset.statusColor }]}
						accessibilityElementsHidden
						importantForAccessibility="no-hide-descendants"
					/>
					<Text style={styles.detail}>
						{resolveAssetStatusLabel(t, { label: asset.statusLabel, code: asset.statusCode })}
					</Text>
				</View>
			</View>
			{crew && (
				<Text style={styles.crew} numberOfLines={1}>
					{crew}
				</Text>
			)}
			<ChevronRight size={20} color={colors.mutedIcon} />
		</TouchableOpacity>
	)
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
	info: { flex: 1, gap: 2 },
	assetName: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	detailLine: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
	detail: { fontSize: fontSize.sm, color: colors.mutedForeground },
	statusDot: { width: 8, height: 8, borderRadius: 4 },
	crew: { maxWidth: '35%', fontSize: fontSize.sm, color: colors.foreground },
}))
