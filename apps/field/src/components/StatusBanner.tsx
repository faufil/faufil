import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleSheet, TouchableOpacity, View } from 'react-native'

import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import type { StatusBannerKind } from '../lib/status-banners'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { statusBannerRow } from './StatusBanner.rows'
import { Text } from './Text'

interface Props {
	kinds: StatusBannerKind[] // gravest first (`activeStatusBanners`)
	liaisonDownForMs: number | null
	onRetryLiaison: () => void
	onAllowLocation: () => void
	onResume: () => void
	soloEndedByClosure?: boolean // The closure ended the Sortie en solo
}

// One banner above the tabs for the amber states; « Voir » unfolds.
export function StatusBanner({
	kinds,
	liaisonDownForMs,
	onRetryLiaison,
	onAllowLocation,
	onResume,
	soloEndedByClosure = false,
}: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const [expanded, setExpanded] = useState(false)

	const rows = kinds.map((kind) =>
		statusBannerRow(kind, {
			t,
			liaisonDownForMs,
			onRetryLiaison,
			onAllowLocation,
			onResume,
			soloEndedByClosure,
		}),
	)
	const first = rows[0]
	// Pausing cuts what the PC sees right now: the one state that interrupts.
	useAnnounceOnAppear(
		first ? `${first.title}. ${first.body}` : null,
		kinds[0] === 'moyen-unavailable' ? 'assertive' : 'polite',
	)
	if (!first) return null

	const others = rows.length - 1
	const shown = expanded ? rows : [first]
	return (
		<View style={styles.container} testID="status-banner">
			{shown.map((row, index) => (
				<View
					key={kinds[index]}
					style={[styles.row, index > 0 && styles.rowDivider]}
					accessibilityRole="alert"
					accessibilityLiveRegion={index === 0 ? 'polite' : 'none'}
					testID={`status-banner-${kinds[index]}`}
				>
					<row.icon size={20} color={colors.warningText} />
					<View style={styles.text}>
						<Text style={styles.title} numberOfLines={1}>
							{row.title}
						</Text>
						<Text style={styles.body} numberOfLines={1}>
							{row.body}
						</Text>
					</View>
					{/* Folded, the first row offers only « +n Voir » (planche 26). Unfolded, every
					    row carries its own action, the first one too, next to « Masquer ». */}
					{row.action && (index > 0 || others === 0 || expanded) && (
						<TouchableOpacity
							style={styles.action}
							onPress={row.action.onPress}
							accessibilityRole="button"
							testID={`status-banner-action-${kinds[index]}`}
						>
							<Text style={styles.actionLabel}>{row.action.label}</Text>
						</TouchableOpacity>
					)}
					{index === 0 && others > 0 && (
						<>
							{!expanded && (
								<Text
									style={styles.count}
									accessibilityLabel={t('field.statusBanner.othersLabel', { count: others })}
								>
									{t('field.statusBanner.others', { count: others })}
								</Text>
							)}
							<TouchableOpacity
								style={styles.action}
								onPress={() => setExpanded((open) => !open)}
								accessibilityRole="button"
								accessibilityState={{ expanded }}
								testID="status-banner-toggle"
							>
								<Text style={styles.actionLabel}>
									{expanded ? t('field.statusBanner.hide') : t('field.statusBanner.show')}
								</Text>
							</TouchableOpacity>
						</>
					)}
				</View>
			))}
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	container: { backgroundColor: colors.warningSurface },
	row: {
		minHeight: 52,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2] + 2,
		paddingLeft: spacing[3] + 2,
		paddingRight: spacing[1],
		paddingVertical: spacing[1],
	},
	rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.warningDivider },
	text: { flex: 1, minWidth: 0 },
	title: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.warningText,
	},
	body: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.warningText },
	count: {
		paddingHorizontal: spacing[2],
		paddingVertical: 2,
		borderRadius: radius.lg,
		overflow: 'hidden',
		backgroundColor: colors.warningText,
		color: colors.warningSurface,
		fontSize: fontSize.sm,
		fontFamily: fontFamily.bold,
	},
	action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[3] },
	actionLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.warningText,
		textDecorationLine: 'underline',
	},
}))
