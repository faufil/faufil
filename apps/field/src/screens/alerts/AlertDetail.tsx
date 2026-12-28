import { Battery, Check, Clock, Map as MapIcon, MapPin, X } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import { Text } from '../../components/Text'
import type { ResponderAlert } from '../../hooks/useResponderAlerts'
import { alertCauseIcon } from '../../lib/alert-cause-icon'
import { alertCauseLabelKey } from '../../lib/alert-cause-label'
import { hasPosition, toDate } from '../../lib/alert-view'
import { formatClockTime } from '../../lib/format-clock-time'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../../theme'
import { ActionFailed } from './AlertListCards'
import {
	type LocateAlert,
	type Position,
	takenByLabel,
	useAgo,
	useAlertTone,
	useDistance,
} from './alert-format'
import type { AlertActions } from './useAlertActions'

interface Props {
	alert: ResponderAlert
	me: Position | null
	myUserId: string | null
	actions: AlertActions
	onLocate: LocateAlert
}

// (screens 08, 09): the detail of an Alerte: who, since when, where and the
// battery, then the actions fixed at the bottom. The back arrow is in the header (the
// screen's own `OperationHeader`). A closed Alerte has no action and says why it closed.
export function AlertDetail({ alert, me, myUserId, actions, onLocate }: Props) {
	const styles = useStyles()
	const [confirmingLift, setConfirmingLift] = useState(false)
	return (
		<View style={styles.root} testID="alert-detail">
			<ScrollView contentContainerStyle={styles.content}>
				<Hero alert={alert} />
				<View style={styles.rows}>
					<StateRow alert={alert} myUserId={myUserId} />
					<PositionRow alert={alert} me={me} onLocate={onLocate} />
					{alert.lastBatteryLevel !== null && <BatteryRow level={alert.lastBatteryLevel} />}
				</View>
			</ScrollView>
			{alert.state !== 'closed' && (
				<Footer
					alert={alert}
					actions={actions}
					confirmingLift={confirmingLift}
					setConfirmingLift={setConfirmingLift}
				/>
			)}
		</View>
	)
}

function Hero({ alert }: { alert: ResponderAlert }) {
	const styles = useStyles()
	const { t } = useTranslation()
	const ago = useAgo(alert.openedAt)
	const tone = useAlertTone(alert)
	const Icon = alertCauseIcon(alert.cause)
	return (
		<View
			style={[styles.hero, { backgroundColor: tone.surface, borderColor: tone.edge }]}
			accessible
			accessibilityRole="header"
		>
			<Icon color={tone.text} size={40} />
			<View style={styles.grow}>
				<View style={styles.heroHead}>
					<Text style={[styles.heroTitle, { color: tone.text }]}>
						{t(alertCauseLabelKey(alert.cause))}
					</Text>
					{ago && <Text style={[styles.heroAgo, { color: tone.text }]}>{ago}</Text>}
				</View>
				<Text style={[styles.heroName, { color: tone.text }]}>
					{alert.userName ?? alert.assetName}
				</Text>
				{alert.userName && (
					<Text style={[styles.heroSub, { color: tone.text }]}>{alert.assetName}</Text>
				)}
			</View>
		</View>
	)
}

function Row({
	icon,
	title,
	lines,
	testID,
	children,
}: {
	icon: React.ReactNode
	title: string
	lines: (string | null)[]
	testID?: string
	children?: React.ReactNode
}) {
	const styles = useStyles()
	return (
		<View style={styles.row}>
			{icon}
			<View style={styles.grow} accessible>
				<Text style={styles.rowTitle} testID={testID}>
					{title}
				</Text>
				{lines.filter(Boolean).map((line) => (
					<Text key={line} style={styles.rowLine}>
						{line}
					</Text>
				))}
			</View>
			{children}
		</View>
	)
}

function StateRow({ alert, myUserId }: { alert: ResponderAlert; myUserId: string | null }) {
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const clock = (value: Date | string | null) => {
		const date = toDate(value)
		return date ? formatClockTime(date, i18n.language) : null
	}
	if (alert.state === 'closed') {
		const closedAt = clock(alert.closedAt)
		return (
			<Row
				icon={<X color={colors.mutedIcon} size={24} />}
				title={
					alert.closeReason
						? t(`field.alerts.closeReason.${alert.closeReason}`)
						: t('field.alerts.stateClosed')
				}
				lines={[closedAt ? t('field.alerts.closedAt', { clock: closedAt }) : null]}
				testID="alert-state"
			/>
		)
	}
	if (alert.state === 'open') {
		const openedAt = clock(alert.openedAt)
		return (
			<Row
				icon={<Clock color={colors.mutedIcon} size={24} />}
				title={t('field.alerts.notTakenYet')}
				lines={[openedAt ? t('field.alerts.raisedAt', { clock: openedAt }) : null]}
				testID="alert-state"
			/>
		)
	}
	const takenAt = clock(alert.acknowledgedAt)
	const title = takenByLabel(t, alert, myUserId)
	return (
		<Row
			icon={<Check color={colors.mutedIcon} size={24} />}
			title={title}
			lines={[takenAt ? t('field.alerts.sinceClock', { clock: takenAt }) : null]}
			testID="alert-state"
		/>
	)
}

function PositionRow({
	alert,
	me,
	onLocate,
}: { alert: ResponderAlert; me: Position | null; onLocate: LocateAlert }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	// Before the early return: a hook must run on every render, and the
	// position often arrives after the Alerte (useDistance returns null without it).
	const distance = useDistance(me, alert, true)
	const icon = <MapPin color={colors.mutedIcon} size={24} />
	if (!hasPosition(alert)) {
		return (
			<View style={styles.divider}>
				<Row icon={icon} title={t('field.alerts.positionUnknown')} lines={[]} />
			</View>
		)
	}
	const captured = toDate(alert.lastCapturedAt)
	return (
		<View style={styles.divider}>
			<Row
				icon={icon}
				title={distance ?? t('field.alerts.position')}
				lines={[
					captured
						? t('field.alerts.positionAt', { clock: formatClockTime(captured, i18n.language) })
						: t('field.alerts.positionTimeUnknown'),
					`${alert.lastLat.toFixed(5)}, ${alert.lastLon.toFixed(5)}`,
				]}
				testID="alert-position"
			>
				<TouchableOpacity
					style={styles.mapButton}
					accessibilityRole="button"
					accessibilityLabel={t('field.alerts.viewOnMap')}
					testID="alert-locate"
					onPress={() => onLocate({ id: alert.id, lat: alert.lastLat, lon: alert.lastLon })}
				>
					<MapIcon color={colors.foreground} size={22} />
					<Text style={styles.mapLabel}>{t('field.alerts.map')}</Text>
				</TouchableOpacity>
			</Row>
		</View>
	)
}

function BatteryRow({ level }: { level: number }) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	return (
		<View style={styles.divider}>
			<Row
				icon={<Battery color={colors.mutedIcon} size={24} />}
				title={t('field.alerts.battery', { level })}
				lines={[t('field.alerts.batteryAtLastReading')]}
			/>
		</View>
	)
}

function Footer({
	alert,
	actions,
	confirmingLift,
	setConfirmingLift,
}: {
	alert: ResponderAlert
	actions: AlertActions
	confirmingLift: boolean
	setConfirmingLift: (value: boolean) => void
}) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { colors } = useTheme()
	const failed = <ActionFailed alert={alert} actions={actions} color={colors.destructive} />
	if (confirmingLift) {
		return (
			<View style={styles.footer}>
				{failed}
				<Text style={styles.rowTitle}>{t('field.alerts.liftConfirmBody')}</Text>
				<View style={styles.footerButtons}>
					<FooterButton
						label={t('field.alerts.liftCancel')}
						testID="alert-lift-cancel"
						onPress={() => setConfirmingLift(false)}
					/>
					<FooterButton
						label={t('field.alerts.liftConfirm')}
						testID="alert-lift-confirm"
						primary
						grow
						disabled={actions.busy}
						onPress={() => actions.lift(alert.id, () => setConfirmingLift(false))}
					/>
				</View>
			</View>
		)
	}
	const open = alert.state === 'open'
	return (
		<View style={styles.footer}>
			{failed}
			<View style={styles.footerButtons}>
				<FooterButton
					label={open ? t('field.alerts.liftShort') : t('field.alerts.lift')}
					accessibilityLabel={t('field.alerts.lift')}
					testID="alert-lift"
					grow={!open}
					onPress={() => setConfirmingLift(true)}
				/>
				{open && (
					<FooterButton
						label={t('field.alerts.acknowledge')}
						testID="alert-acknowledge"
						primary
						grow
						disabled={actions.busy}
						onPress={() => actions.acknowledge(alert.id)}
					/>
				)}
			</View>
		</View>
	)
}

function FooterButton({
	label,
	accessibilityLabel,
	testID,
	primary,
	grow,
	disabled,
	onPress,
}: {
	label: string
	accessibilityLabel?: string
	testID: string
	primary?: boolean
	grow?: boolean
	disabled?: boolean
	onPress: () => void
}) {
	const styles = useStyles()
	return (
		<TouchableOpacity
			style={[
				primary ? styles.primary : styles.secondary,
				grow && styles.grow,
				disabled && styles.disabled,
			]}
			disabled={disabled}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			testID={testID}
		>
			<Text style={primary ? styles.primaryLabel : styles.secondaryLabel}>{label}</Text>
		</TouchableOpacity>
	)
}

const useStyles = themedStyles((colors) => ({
	root: { flex: 1 },
	content: { padding: spacing[4], gap: spacing[4] },
	grow: { flex: 1, gap: 2 },
	disabled: { opacity: 0.5 },
	hero: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		borderWidth: 1,
		borderRadius: radius['2xl'],
		padding: spacing[4],
	},
	heroHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing[2] },
	heroTitle: { flex: 1, fontSize: fontSize['3xl'], fontFamily: fontFamily.heading.bold },
	heroAgo: { fontSize: fontSize.base, fontFamily: fontFamily.bold },
	heroName: { fontSize: fontSize.lg, fontFamily: fontFamily.bold },
	heroSub: { fontSize: fontSize.base, fontFamily: fontFamily.normal },
	rows: {
		backgroundColor: colors.card,
		borderColor: colors.border,
		borderWidth: 1,
		borderRadius: radius.xl,
		overflow: 'hidden',
	},
	divider: { borderTopWidth: 1, borderTopColor: colors.border },
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[4],
		padding: spacing[4],
		minHeight: 56,
	},
	rowTitle: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.foreground },
	rowLine: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
	},
	mapButton: {
		minHeight: 48,
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[2],
		paddingHorizontal: spacing[4],
		borderRadius: radius.xl,
		backgroundColor: colors.muted,
	},
	mapLabel: { fontSize: fontSize.base, fontFamily: fontFamily.bold, color: colors.foreground },
	footer: {
		gap: spacing[3],
		padding: spacing[4],
		borderTopWidth: 1,
		borderTopColor: colors.border,
		backgroundColor: colors.background,
	},
	footerButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
	primary: {
		minHeight: 52,
		borderRadius: radius.xl,
		backgroundColor: colors.primary,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[4],
		paddingVertical: spacing[2],
	},
	primaryLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.primaryForeground,
	},
	secondary: {
		minHeight: 52,
		borderRadius: radius.xl,
		borderWidth: 1,
		borderColor: colors.border,
		backgroundColor: colors.card,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: spacing[5],
		paddingVertical: spacing[2],
	},
	secondaryLabel: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.bold,
		color: colors.foreground,
	},
}))
