import { Map as MapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'

import { Text } from '../../components/Text'
import type { ResponderAlert } from '../../hooks/useResponderAlerts'
import { alertCauseIcon } from '../../lib/alert-cause-icon'
import { alertCauseLabelKey } from '../../lib/alert-cause-label'
import { alertSeverity, hasPosition } from '../../lib/alert-view'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'
import {
	type AlertTone,
	type LocateAlert,
	type Position,
	takenByLabel,
	useAgo,
	useAlertTone,
	useDistance,
} from './alert-format'
import type { AlertActions } from './useAlertActions'

interface CardProps {
	alert: ResponderAlert
	me: Position | null
	actions: AlertActions
	onOpen: () => void
	onLocate: LocateAlert
}

// (screens 07, 10): an Alerte in progress. A SOS is a red card with « Prendre en
// charge » and « Carte »; a doubt is amber and keeps « Prendre en charge » while open; a low
// battery is neutral, without a button. The buttons act without opening the detail; the
// rest of the card opens it.
export function ActiveAlertCard({ alert, me, actions, onOpen, onLocate }: CardProps) {
	const styles = useStyles()
	const { t } = useTranslation()
	const tone = useAlertTone(alert)
	const ago = useAgo(alert.openedAt)
	const distance = useDistance(me, alert)
	const sos = alertSeverity(alert.cause) === 'distress'
	const sosLine = [alert.userName ? alert.assetName : null, distance].filter(Boolean).join(' · ')
	const Icon = alertCauseIcon(alert.cause)
	const taken = alert.state === 'acknowledged' && (
		<Text style={[styles.line, { color: tone.text }]} testID={`alert-card-taken-${alert.id}`}>
			{takenByLabel(t, alert, null)}
		</Text>
	)
	const title = (
		<Text style={[sos ? styles.sosTitle : styles.title, { color: tone.text }]}>
			{t(alertCauseLabelKey(alert.cause))}
		</Text>
	)
	const agoText = ago && (
		<Text style={[sos ? styles.sosAgo : styles.ago, { color: tone.text }]}>{ago}</Text>
	)
	return (
		<View
			style={[
				sos ? styles.sos : styles.card,
				{ backgroundColor: tone.surface, borderColor: tone.edge },
			]}
		>
			<TouchableOpacity
				onPress={onOpen}
				accessibilityRole="button"
				accessibilityHint={t('field.alerts.openDetail')}
				testID={`alert-row-${alert.id}`}
				style={sos ? styles.sosBody : styles.body}
			>
				{sos ? (
					<>
						<View style={styles.sosHead}>
							<Icon color={tone.text} size={32} />
							{title}
							{agoText}
						</View>
						<Text style={[styles.sosName, { color: tone.text }]}>
							{alert.userName ?? alert.assetName}
						</Text>
						{sosLine !== '' && <Text style={[styles.line, { color: tone.text }]}>{sosLine}</Text>}
						{taken}
					</>
				) : (
					<>
						<Icon color={tone.text} size={26} />
						<View style={styles.grow}>
							<View style={styles.titleRow}>
								{title}
								{agoText}
							</View>
							<Text style={[styles.line, { color: tone.text }]}>
								{[alert.userName, alert.assetName].filter(Boolean).join(' · ')}
							</Text>
							{taken}
						</View>
					</>
				)}
			</TouchableOpacity>
			<CardButtons alert={alert} actions={actions} tone={tone} onLocate={onLocate} />
			<ActionFailed alert={alert} actions={actions} color={tone.text} />
		</View>
	)
}

// « Prendre en charge » while open (not on a low battery), and « Carte » on a SOS with a position.
function CardButtons({
	alert,
	actions,
	tone,
	onLocate,
}: { alert: ResponderAlert; actions: AlertActions; tone: AlertTone; onLocate: LocateAlert }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const sos = alertSeverity(alert.cause) === 'distress'
	const canTake = alert.state === 'open' && alertSeverity(alert.cause) !== 'info'
	if (!canTake && !(sos && hasPosition(alert))) return null
	return (
		<View style={styles.buttons}>
			{canTake && <TakeChargeButton alert={alert} actions={actions} tone={tone} sos={sos} />}
			{sos && hasPosition(alert) && (
				<TouchableOpacity
					style={styles.sosMap}
					onPress={() => onLocate({ id: alert.id, lat: alert.lastLat, lon: alert.lastLon })}
					accessibilityRole="button"
					accessibilityLabel={t('field.alerts.viewOnMap')}
					testID={`alert-card-map-${alert.id}`}
				>
					<MapIcon color={tone.text} size={22} />
					<Text style={[styles.buttonLabel, { color: tone.text }]}>{t('field.alerts.map')}</Text>
				</TouchableOpacity>
			)}
		</View>
	)
}

function TakeChargeButton({
	alert,
	actions,
	tone,
	sos,
}: { alert: ResponderAlert; actions: AlertActions; tone: AlertTone; sos: boolean }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<TouchableOpacity
			style={[
				styles.take,
				sos
					? {
							backgroundColor: colors.destructiveForeground,
							borderColor: colors.destructiveForeground,
						}
					: { borderColor: tone.edge },
				actions.busy && styles.disabled,
			]}
			disabled={actions.busy}
			onPress={() => actions.acknowledge(alert.id)}
			accessibilityRole="button"
			testID={`alert-card-acknowledge-${alert.id}`}
		>
			<Text style={[styles.buttonLabel, { color: sos ? colors.dangerFill : tone.text }]}>
				{t('field.alerts.acknowledge')}
			</Text>
		</TouchableOpacity>
	)
}

// The error of the last action, under the Alerte it was about (card or detail).
export function ActionFailed({
	alert,
	actions,
	color,
}: { alert: ResponderAlert; actions: AlertActions; color: string }) {
	const styles = useStyles()
	const { t } = useTranslation()
	if (actions.failedId !== alert.id) return null
	return (
		<Text style={[styles.failed, { color }]} accessibilityRole="alert" testID="alert-failed">
			{t('field.alerts.actionFailed')}
		</Text>
	)
}

// « Terminées récemment », one card with a line per Alerte: the cause, the Moyen,
// why it ended and since when.
export function ClosedAlertsCard({
	alerts,
	onOpen,
}: { alerts: ResponderAlert[]; onOpen: (id: string) => void }) {
	const styles = useStyles()
	return (
		<View style={styles.closed}>
			{alerts.map((alert, index) => (
				<ClosedAlertRow
					key={alert.id}
					alert={alert}
					first={index === 0}
					onPress={() => onOpen(alert.id)}
				/>
			))}
		</View>
	)
}

function ClosedAlertRow({
	alert,
	first,
	onPress,
}: { alert: ResponderAlert; first: boolean; onPress: () => void }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const ago = useAgo(alert.closedAt ?? alert.openedAt)
	const Icon = alertCauseIcon(alert.cause)
	const reason = alert.closeReason && t(`field.alerts.closedShortReason.${alert.closeReason}`)
	return (
		<TouchableOpacity
			onPress={onPress}
			accessibilityRole="button"
			accessibilityHint={t('field.alerts.openDetail')}
			testID={`alert-row-${alert.id}`}
			style={[styles.closedRow, !first && styles.closedDivider]}
		>
			<Icon color={colors.mutedIcon} size={24} />
			<View style={styles.grow}>
				<Text style={styles.title}>{t(alertCauseLabelKey(alert.cause))}</Text>
				<Text style={styles.closedLine}>
					{[alert.assetName, reason].filter(Boolean).join(' · ')}
				</Text>
			</View>
			{ago && <Text style={styles.closedLine}>{ago}</Text>}
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	grow: { flex: 1, gap: 2 },
	disabled: { opacity: 0.5 },
	failed: { fontSize: fontSize.sm, fontFamily: fontFamily.medium },
	line: { fontSize: fontSize.base, fontFamily: fontFamily.normal },
	title: {
		flex: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
	ago: { fontSize: fontSize.sm, fontFamily: fontFamily.normal },
	buttonLabel: { fontSize: fontSize.base, fontFamily: fontFamily.bold },
	card: { borderWidth: 1, borderRadius: radius.xl, padding: spacing[4], gap: spacing[3] },
	body: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], minHeight: 48 },
	titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing[2] },
	sos: { borderWidth: 1, borderRadius: radius['2xl'], padding: spacing[4], gap: spacing[4] },
	sosBody: { gap: 2 },
	sosHead: {
		flexDirection: 'row',
		alignItems: 'center',
		flexWrap: 'wrap',
		gap: spacing[3],
		marginBottom: spacing[3],
	},
	sosTitle: { flex: 1, fontSize: fontSize['2xl'], fontFamily: fontFamily.heading.bold },
	sosAgo: { fontSize: fontSize.base, fontFamily: fontFamily.bold },
	sosName: { fontSize: fontSize.lg, fontFamily: fontFamily.bold },
	buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
	take: {
		flexGrow: 1,
		minHeight: 52,
		borderWidth: 1,
		borderRadius: radius.xl,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
	},
	sosMap: {
		minHeight: 52,
		borderRadius: radius.xl,
		backgroundColor: colors.dangerFillEdge,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[2],
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
	},
	closed: {
		backgroundColor: colors.card,
		borderColor: colors.border,
		borderWidth: 1,
		borderRadius: radius.xl,
		overflow: 'hidden',
	},
	closedRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		padding: spacing[4],
		minHeight: 56,
	},
	closedDivider: { borderTopWidth: 1, borderTopColor: colors.border },
	closedLine: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
	},
}))
