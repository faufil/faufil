import { useTranslation } from 'react-i18next'
import { ScrollView } from 'react-native'

import { RingerMutedCard, RingerRingsLine } from '../../components/AlertRingerNotice'
import { Text } from '../../components/Text'
import type { AlertRinger } from '../../hooks/useAlertRinger'
import type { ResponderAlert } from '../../hooks/useResponderAlerts'
import type { ResponderSoloOuting } from '../../hooks/useResponderSoloOutings'
import { sortAlerts, sortClosedAlerts } from '../../lib/alert-order'
import { fontFamily, fontSize, spacing, themedStyles } from '../../theme'
import { ActiveAlertCard, ClosedAlertsCard } from './AlertListCards'
import { AlertsEmpty, AlertsNoNews, AlertsSection } from './AlertsEmpty'
import { SoloOutingsCard } from './SoloOutingsCard'
import type { LocateAlert, Position } from './alert-format'
import type { AlertActions } from './useAlertActions'

interface Props {
	alerts: ResponderAlert[]
	// The Sorties en solo in progress, nearest deadline first.
	soloOutings: ResponderSoloOuting[]
	loading: boolean
	failed: boolean
	updatedAt: Date | null
	liaisonLost: boolean
	me: Position | null
	ringer: AlertRinger | null
	actions: AlertActions
	select: (id: string) => void
	onLocate: LocateAlert
}

// (screens 05 to 07): the Alertes tab's list, out of AlertsScreen. The Alertes in
// progress, then the Sorties en solo, then those that ended recently.
export function AlertsList({ alerts, soloOutings, loading, failed, updatedAt, ...rest }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { liaisonLost, me, ringer, actions, select, onLocate } = rest
	const active = sortAlerts(alerts.filter((alert) => alert.state !== 'closed'))
	const closed = sortClosedAlerts(alerts.filter((alert) => alert.state === 'closed'))
	const nothingInProgress = !failed && !loading && active.length === 0
	return (
		<ScrollView contentContainerStyle={styles.content} testID="alerts-screen">
			<RingerMutedCard ringer={ringer} />
			{liaisonLost && <AlertsNoNews updatedAt={updatedAt} />}
			{failed && !liaisonLost && <Text style={styles.muted}>{t('field.alerts.loadFailed')}</Text>}
			{nothingInProgress && !liaisonLost && (
				<>
					<AlertsEmpty />
					<RingerRingsLine ringer={ringer} />
				</>
			)}
			{active.length > 0 && (
				<AlertsSection title={t('field.alerts.activeSection')}>
					{active.map((alert) => (
						<ActiveAlertCard
							key={alert.id}
							alert={alert}
							me={me}
							actions={actions}
							onOpen={() => select(alert.id)}
							onLocate={onLocate}
						/>
					))}
				</AlertsSection>
			)}
			{soloOutings.length > 0 && (
				<AlertsSection title={t('field.alerts.soloSection')}>
					<SoloOutingsCard outings={soloOutings} onLocate={onLocate} />
				</AlertsSection>
			)}
			{closed.length > 0 && (
				<AlertsSection title={t('field.alerts.closedSection')}>
					<ClosedAlertsCard alerts={closed} onOpen={select} />
				</AlertsSection>
			)}
		</ScrollView>
	)
}

const useStyles = themedStyles((colors) => ({
	content: { padding: spacing[4], gap: spacing[5] },
	muted: { fontSize: fontSize.sm, fontFamily: fontFamily.normal, color: colors.mutedForeground },
}))
