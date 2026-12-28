import { useTranslation } from 'react-i18next'

import { ActiveAlertRow } from './active-alert-row'
import { AlertLiftDialog } from './alert-lift-dialog'
import { alertViaSms, useSmsReceipts } from './sms-receipts'
import { useAlertAge } from './use-alert-age'
import type { MapPoint } from './use-map-locate'
import { type AlertsAccess, useOperationAlerts } from './use-operation-alerts'

// The Alertes of the Operation, above the workspace until they
// are closed. The cause is written out: colour is not the only signal.
export interface AlertsBannerProps {
	operationId: string
	// Who is looking: Admin, Éditeur and the Responsables d'alerte read the Alertes.
	access: AlertsAccess
	assets: { id: string; name: string; statusId?: string | null }[]
	members: { userId: string; userName: string }[]
	// Opens the map on the Moyen, at the Alerte's last known position when it has one.
	onShowOnMap: (assetId: string, point: MapPoint | null) => void
}

export function AlertsBanner({
	operationId,
	access,
	assets,
	members,
	onShowOnMap,
}: AlertsBannerProps) {
	const { t } = useTranslation()
	const age = useAlertAge()
	const alerts = useOperationAlerts(operationId, access)
	const smsReceipts = useSmsReceipts(operationId)
	const { active } = alerts
	if (active.length === 0) return null

	const assetName = (id: string) => assets.find((a) => a.id === id)?.name ?? '—'
	const memberName = (id: string | null) => members.find((m) => m.userId === id)?.userName ?? '—'

	return (
		<section
			aria-label={t('workspace.alerts.region')}
			data-testid="alerts-banner"
			className="flex shrink-0 flex-col gap-2 border-b bg-background px-4 py-2"
		>
			{active.map((alert) => (
				<ActiveAlertRow
					key={alert.id}
					alert={alert}
					operationId={operationId}
					assetName={assetName(alert.assetId)}
					takenBy={alert.acknowledgedBy ? memberName(alert.acknowledgedBy) : null}
					age={age(alert.openedAt)}
					assets={assets}
					busy={alerts.busy}
					canDispatch={access.canManageOps}
					onShowOnMap={onShowOnMap}
					onAcknowledge={() => alerts.acknowledge(alert)}
					onLift={() => alerts.setLiftTarget(alert)}
					smsVia={alertViaSms(smsReceipts, alert.id)}
				/>
			))}
			<AlertLiftDialog alerts={alerts} />
		</section>
	)
}
