import { Footprints } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { Text } from '../../components/Text'
import { useNow } from '../../hooks/useNow'
import type { ResponderSoloOuting } from '../../hooks/useResponderSoloOutings'
import { toDate } from '../../lib/alert-view'
import { formatClockTime } from '../../lib/format-clock-time'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'
import type { LocateAlert } from './alert-format'

// (screen 06): « Sorties en solo », one card with a line per Sortie in progress, the
// nearest deadline first (the server's order). A line shows the person, their Moyen (or the
// announced absence of network) and the Check-in deadline the server holds; past it, before
// the Alerte opens, « Check-in attendu » in amber. With a known position the line shows the
// Moyen on the Map; without one it is not a button.
export function SoloOutingsCard({
	outings,
	onLocate,
}: { outings: ResponderSoloOuting[]; onLocate: LocateAlert }) {
	const styles = useStyles()
	const now = useNow()
	return (
		<View style={styles.card} testID="solo-outings">
			{outings.map((outing, index) => (
				<SoloOutingRow
					key={outing.id}
					outing={outing}
					now={now}
					first={index === 0}
					onLocate={onLocate}
				/>
			))}
		</View>
	)
}

function SoloOutingRow({
	outing,
	now,
	first,
	onLocate,
}: { outing: ResponderSoloOuting; now: number; first: boolean; onLocate: LocateAlert }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const clock = (value: Date | string) =>
		formatClockTime(toDate(value) ?? new Date(value), i18n.language)
	const dueAt = toDate(outing.checkInDueAt)
	const due = dueAt !== null && dueAt.getTime() <= now
	const noNetworkUntil = toDate(outing.noNetworkUntil)
	const offline = noNetworkUntil !== null && noNetworkUntil.getTime() > now
	const subtitle = offline
		? t('field.alerts.soloNoNetworkUntil', { time: clock(noNetworkUntil) })
		: outing.userName
			? outing.assetName
			: null
	const deadlineColor = due ? colors.warningText : colors.foreground
	const content = (
		<>
			<Footprints color={colors.primaryStrong} size={22} />
			<View style={styles.grow}>
				<Text style={styles.name}>{outing.userName ?? outing.assetName}</Text>
				{subtitle && <Text style={styles.muted}>{subtitle}</Text>}
			</View>
			<View style={styles.deadline}>
				<Text style={[styles.deadlineLabel, due && { color: colors.warningText }]}>
					{t(due ? 'field.alerts.soloCheckInDue' : 'field.alerts.soloCheckIn')}
				</Text>
				{dueAt && (
					<Text style={[styles.deadlineTime, { color: deadlineColor }]}>{clock(dueAt)}</Text>
				)}
			</View>
		</>
	)
	const rowStyle = [styles.row, !first && styles.divider]
	const { lastLat, lastLon } = outing
	if (lastLat === null || lastLon === null) {
		return (
			<View style={rowStyle} testID={`solo-outing-${outing.id}`} accessible>
				{content}
			</View>
		)
	}
	return (
		<TouchableOpacity
			style={rowStyle}
			onPress={() => onLocate({ id: outing.id, lat: lastLat, lon: lastLon })}
			accessibilityRole="button"
			accessibilityHint={t('field.alerts.soloShowOnMap')}
			testID={`solo-outing-${outing.id}`}
		>
			{content}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	card: {
		backgroundColor: colors.card,
		borderColor: colors.border,
		borderWidth: 1,
		borderRadius: radius.xl,
		overflow: 'hidden',
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[3],
		minHeight: 64,
	},
	divider: { borderTopWidth: 1, borderTopColor: colors.border },
	grow: { flex: 1, gap: 3 },
	name: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.foreground },
	muted: { fontSize: fontSize.base, fontFamily: fontFamily.normal, color: colors.mutedForeground },
	deadline: { alignItems: 'flex-end' },
	deadlineLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
	},
	deadlineTime: { fontSize: fontSize.base, fontFamily: fontFamily.bold },
}))
