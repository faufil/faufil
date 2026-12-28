import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { AlertDispatchSelect } from './alert-dispatch-select'
import { type AlertRow, type AlertSeverity, alertSeverity } from './alert-presentation'
import { type SmsVia, smsViaText } from './sms-receipts'
import { formatClock } from './use-alert-age'
import type { MapPoint } from './use-map-locate'

// One active Alerte of the banner: tinted fills, the SOS alone is solid.
const SECONDARY = 'bg-card text-foreground dark:bg-card'
const ON_SOS =
	'border-white bg-transparent text-white hover:bg-white/15 hover:text-white dark:border-white dark:bg-transparent dark:hover:bg-white/15'

export const SEVERITY_STYLE = {
	distress: {
		variant: 'sos',
		primary: 'bg-white text-red-700 hover:bg-white/90',
		secondary: ON_SOS,
	},
	doubt: {
		variant: 'warning',
		// Darkens on hover: a see-through hover would fall under 4.5:1 on the tint.
		primary: 'bg-amber-700 text-white hover:bg-amber-700 hover:brightness-90',
		secondary: SECONDARY,
	},
	info: {
		variant: 'info',
		primary: 'bg-warm-800 text-white hover:bg-warm-800/90',
		secondary: SECONDARY,
	},
} as const satisfies Record<AlertSeverity, object>

export interface ActiveAlertRowProps {
	alert: AlertRow
	operationId: string
	assetName: string
	takenBy: string | null
	age: string
	assets: { id: string; name: string; statusId?: string | null }[]
	busy: boolean
	// « Dépêcher un Moyen » stays with Admin and Éditeur: a Responsable who is
	// Membre takes the Alerte in charge and lifts it, as on the App Terrain.
	canDispatch: boolean
	onShowOnMap: (assetId: string, point: MapPoint | null) => void
	onAcknowledge: () => void
	onLift: () => void
	smsVia?: SmsVia | null // The SOS came by SMS
}

export function ActiveAlertRow({
	alert,
	operationId,
	assetName,
	takenBy,
	age,
	assets,
	busy,
	canDispatch,
	onShowOnMap,
	onAcknowledge,
	onLift,
	smsVia,
}: ActiveAlertRowProps) {
	const { t } = useTranslation()
	const severity = alertSeverity(alert.cause)
	const style = SEVERITY_STYLE[severity]
	const showOnMap = () =>
		onShowOnMap(
			alert.assetId,
			alert.lastLat !== null && alert.lastLon !== null
				? { lat: alert.lastLat, lon: alert.lastLon }
				: null,
		)

	return (
		<Alert
			variant={style.variant}
			role={severity === 'distress' ? 'alert' : 'status'}
			data-testid="active-alert"
			data-severity={severity}
			data-cause={alert.cause}
			className="flex flex-wrap items-center gap-x-4 gap-y-2"
		>
			<TriangleAlert className="size-5 shrink-0" aria-hidden />
			<div className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="font-semibold">
					{t(`workspace.alerts.cause.${alert.cause}`)} · {assetName}
				</span>
				<AlertDetails
					alert={alert}
					takenBy={takenBy}
					age={age}
					onShowOnMap={showOnMap}
					smsVia={smsVia ?? null}
				/>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{alert.state === 'open' && (
					<Button type="button" className={style.primary} disabled={busy} onClick={onAcknowledge}>
						{t('workspace.alerts.acknowledge')}
					</Button>
				)}
				<Button
					type="button"
					variant="outline"
					className={style.secondary}
					disabled={busy}
					onClick={onLift}
				>
					{t('workspace.alerts.lift')}
				</Button>
				{canDispatch && (
					<AlertDispatchSelect
						operationId={operationId}
						targetAssetId={alert.assetId}
						assets={assets}
						onDispatched={showOnMap}
						className={cn(style.secondary, '[&>option]:bg-background [&>option]:text-foreground')}
					/>
				)}
			</div>
		</Alert>
	)
}

// The line under the cause: age, who took it, and the last known position.
function AlertDetails({
	alert,
	takenBy,
	age,
	onShowOnMap,
	smsVia,
}: {
	alert: AlertRow
	takenBy: string | null
	age: string
	onShowOnMap: () => void
	smsVia: SmsVia | null
}) {
	const { t, i18n } = useTranslation()
	const severity = alertSeverity(alert.cause)
	const battery =
		severity === 'info' && alert.lastBatteryLevel !== null
			? t('workspace.equipes.batteryPercent', { percent: Math.round(alert.lastBatteryLevel) })
			: null
	const openedKey =
		severity === 'doubt'
			? 'workspace.alerts.since'
			: battery
				? 'workspace.alerts.agoAfter'
				: 'workspace.alerts.ago'
	const hasPosition = alert.lastLat !== null && alert.lastLon !== null

	return (
		<span className="text-xs">
			{battery && `${battery} · `}
			{t(openedKey, { since: age })}
			{alert.state === 'acknowledged'
				? ` · ${t('workspace.alerts.takenBy', { name: takenBy ?? '—' })}`
				: severity !== 'info' && ` · ${t('workspace.alerts.stateOpen')}`}
			{' · '}
			{hasPosition ? (
				<button type="button" onClick={onShowOnMap} className="underline underline-offset-2">
					{t('workspace.alerts.lastPosition', {
						time: alert.lastCapturedAt ? formatClock(alert.lastCapturedAt, i18n.language) : '—',
					})}
				</button>
			) : (
				t('workspace.alerts.noPosition')
			)}
			{smsVia && ` · ${smsViaText(t, i18n.language, smsVia)}`}
		</span>
	)
}
