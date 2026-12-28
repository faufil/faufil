import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useFieldRealtimeEvent } from '../hooks/useFieldRealtimeEvent'
import { useFieldSession } from '../hooks/useFieldSession'
import { resolveAssetStatusLabel } from '../lib/asset-status-label'
import { crewLine, othersOnField } from '../lib/others-on-field'
import { resolveQueryLoadState } from '../lib/query-load-state'
import { teamHeaderLabel } from '../lib/team-roster'
import { useTRPC } from '../lib/trpc'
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
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { session } = useFieldSession()
	const rosterQuery = trpc.assignment.listMyOrganizationRoster.queryOptions(
		{ operationId },
		// The 15s poll stays as a fallback (missed/dropped signal, brief
		// AppState-driven reconnection gap), same reasoning as MapScreen's teammates
		// query; the subscription below is what removes the up-to-15s delay in
		// the common case.
		{ refetchInterval: 15_000 },
	)
	const rosterResult = useQuery(rosterQuery)
	const { data } = rosterResult
	// Same three-state rule as the "Moi" tab: an empty roster behind a spinner
	// that can never resolve is exactly what this ticket set out to end.
	const rosterLoadState = resolveQueryLoadState(rosterResult)

	// Every Asset/Team/Assignment change in this Operation can shift this
	// screen's roster (a Status recolor, a rename, a Team attach/detach, a crew
	// change), so any of those variants re-fetches it. Reads off the
	// single merged field channel (mounted once in MainTabs.tsx) instead of its
	// own `realtime.subscribe` subscription. Position events on the same channel
	// are ignored.
	useFieldRealtimeEvent((event) => {
		if (
			event.type === 'asset.created' ||
			event.type === 'asset.updated' ||
			event.type === 'asset.deleted' ||
			event.type === 'team.created' ||
			event.type === 'team.updated' ||
			event.type === 'team.deleted' ||
			event.type === 'assignment.changed'
		) {
			queryClient.invalidateQueries({ queryKey: rosterQuery.queryKey })
		}
	})
	const teams = useMemo(() => othersOnField(data ?? [], session?.user.id), [data, session?.user.id])

	return (
		<View style={styles.section}>
			<Text style={styles.title} accessibilityRole="header">
				{t('field.asset.rosterTitle')}
			</Text>
			{rosterLoadState !== 'ready' ? (
				<QueryLoadPlaceholder
					state={rosterLoadState}
					onRetry={() => void queryClient.refetchQueries({ queryKey: rosterQuery.queryKey })}
				/>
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
