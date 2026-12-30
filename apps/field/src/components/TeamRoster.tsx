import { Fragment, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useFieldRoster } from '../hooks/useFieldRoster'
import { useFieldSession } from '../hooks/useFieldSession'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { crewLine, othersOnField } from '../lib/others-on-field'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { teamHeaderLabel } from '../lib/team-roster'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { AssetRow } from './AssetRow'
import { QueryLoadPlaceholder } from './QueryLoadPlaceholder'
import { Text } from './Text'

interface Props {
	operationId: string
	// "localiser sur la carte": crewUserIds lets the caller cross-reference
	// this Asset against the Map tab's own per-user teammate positions (no
	// per-Asset position endpoint exists for App Terrain — see MapScreen.tsx).
	onLocateAsset: (assetId: string, assetName: string, crewUserIds: string[]) => void
}

// « Sur le terrain » — a section of AssetScreen's « Moi » tab (folding in the
// old TeamScreen), inside its ScrollView. Per maquette 02: « Votre équipe »,
// then each Team under its name, then « Sans équipe », each group in its own card. The
// caller's own Moyen is in the card above, not here.
export function TeamRoster({ operationId, onLocateAsset }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { session } = useFieldSession()
	const { rosterResult, uncrewed, refetch } = useFieldRoster(operationId)
	const { data } = rosterResult
	// Same three-state rule as the "Moi" tab: the crews decide it. The list of Moyens
	// nobody is on only adds to it, and stays empty on a server without it.
	const rosterLoadState = resolveQueryLoadState(rosterResult)
	const teams = useMemo(
		() => othersOnField(data ?? [], session?.user.id, uncrewed),
		[data, session?.user.id, uncrewed],
	)

	return (
		<View style={styles.section}>
			<Text style={styles.title} accessibilityRole="header">
				{t('field.asset.rosterTitle')}
			</Text>
			{rosterLoadState !== 'ready' ? (
				<QueryLoadPlaceholder state={rosterLoadState} onRetry={refetch} />
			) : teams.length === 0 ? (
				<Text style={styles.empty}>{t('field.team.nobodyElse')}</Text>
			) : (
				teams.map((team) => (
					<Fragment key={team.teamName ?? '__none__'}>
						<Text style={styles.groupTitle} accessibilityRole="header">
							{teamHeaderLabel(t, team)}
						</Text>
						<View style={styles.group}>
							{team.assets.map((asset, index) => (
								<View key={asset.assetId} style={index > 0 && styles.rowDivider}>
									<AssetRow
										name={asset.assetName}
										icon={asset.assetTypeIcon}
										statusColor={asset.statusColor}
										statusLabel={resolveAssetStatusLabel(t, {
											label: asset.statusLabel,
											code: asset.statusCode,
										})}
										crewLine={crewLine(asset.assetName, asset.crew)}
										noUserLabel={asset.crew.length === 0 ? t('field.team.noUser') : null}
										noPositionLabel={t('field.team.noPosition')}
										showOnMapHint={t('field.team.showOnMap')}
										onShowOnMap={
											asset.hasPosition
												? () =>
														onLocateAsset(
															asset.assetId,
															asset.assetName,
															asset.crew.map((member) => member.userId),
														)
												: null
										}
									/>
								</View>
							))}
						</View>
					</Fragment>
				))
			)}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	section: { width: '100%', gap: spacing[2] },
	title: {
		marginLeft: spacing[1],
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
	},
	groupTitle: {
		marginLeft: spacing[1],
		fontSize: 14,
		fontFamily: fontFamily.bold,
		color: colors.mutedForeground,
	},
	// Same edges as the Moi card above: full width, 14 px corners, no inner padding.
	group: {
		backgroundColor: colors.card,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: 'hidden',
	},
	rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
	empty: { marginLeft: spacing[1], fontSize: fontSize.base, color: colors.mutedForeground },
}))
