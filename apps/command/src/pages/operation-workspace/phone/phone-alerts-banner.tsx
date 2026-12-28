import { LocateFixed, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { alertVariants } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { SEVERITY_STYLE } from '../active-alert-row'
import { AlertLiftDialog } from '../alert-lift-dialog'
import { type AlertRow, alertSeverity } from '../alert-presentation'
import { AlertsBanner, type AlertsBannerProps } from '../alerts-banner'
import { useAlertAge } from '../use-alert-age'
import { alertPoint, useOperationAlerts } from '../use-operation-alerts'
import { PhoneAlertsDialog } from './phone-alerts-dialog'
import { usePhoneShowOnMap } from './use-phone-show-on-map'

const ACTION = 'h-11 px-3.5 font-bold text-[0.94rem]'

// Below the phone's header, on every tab: the first open Alerte (the order of
// the desktop banner: not yet taken first, then the gravest), « + 2 autres » for the rest. Once
// taken in charge it shrinks to one line, so the tab below keeps its room.
export function PhoneAlertsBanner(props: AlertsBannerProps) {
	const { operationId, access, assets, members } = props
	const { t } = useTranslation()
	const age = useAlertAge()
	const alerts = useOperationAlerts(operationId, access)
	const showOnMap = usePhoneShowOnMap(operationId, props.onShowOnMap)
	const [listOpen, setListOpen] = useState(false)
	const [top, ...others] = alerts.active
	if (!top) return null

	const severity = alertSeverity(top.cause)
	const style = SEVERITY_STYLE[severity]
	const assetName = assets.find((a) => a.id === top.assetId)?.name ?? '—'
	const takenBy =
		top.acknowledgedBy === access.myMembership?.userId
			? t('workspace.alerts.phone.takenByMe')
			: t('workspace.alerts.takenBy', {
					name: members.find((m) => m.userId === top.acknowledgedBy)?.userName ?? '—',
				})
	const show = () => showOnMap(top.assetId, alertPoint(top))
	// A SOS is announced at once, as on the desktop (active-alert-row.tsx).
	const rowProps = {
		role: severity === 'distress' ? 'alert' : 'status',
		'data-testid': 'active-alert',
		'data-cause': top.cause,
	}
	const more = others.length > 0 && (
		<button
			type="button"
			onClick={() => setListOpen(true)}
			className="min-h-11 shrink-0 px-1 font-bold text-sm underline underline-offset-2"
		>
			{t('workspace.alerts.phone.others', { count: others.length })}
		</button>
	)

	return (
		<section
			aria-label={t('workspace.alerts.region')}
			data-testid="alerts-banner"
			data-severity={severity}
			className={cn(alertVariants({ variant: style.variant }), 'shrink-0 rounded-none')}
		>
			{top.state === 'acknowledged' ? (
				<div className="-my-2 flex items-center gap-2.5" {...rowProps}>
					<TriangleAlert className="size-5 shrink-0" aria-hidden />
					<button type="button" onClick={show} className="min-h-11 min-w-0 flex-1 text-left">
						<strong className="block truncate text-[0.94rem] leading-tight">{assetName}</strong>
						<span className="block truncate text-[0.8rem]">
							{t(`workspace.alerts.cause.${top.cause}`)} · {takenBy}
						</span>
					</button>
					{more}
					<LiftButton className={style.secondary} alerts={alerts} alert={top} />
				</div>
			) : (
				<div className="flex flex-col gap-2.5" {...rowProps}>
					<div className="flex items-start gap-2.5">
						<TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
						<div className="min-w-0 flex-1">
							<strong className="block font-bold text-base leading-snug">
								{t(`workspace.alerts.cause.${top.cause}`)} · {assetName}
							</strong>
							<span className="text-sm">
								{t(severity === 'doubt' ? 'workspace.alerts.since' : 'workspace.alerts.ago', {
									since: age(top.openedAt),
								})}
								{severity !== 'info' && ` · ${t('workspace.alerts.stateOpen')}`}
							</span>
						</div>
						{more}
					</div>
					<div className="flex gap-2">
						<Button
							type="button"
							className={cn(ACTION, 'min-w-0 flex-1', style.primary)}
							disabled={alerts.busy}
							onClick={() => alerts.acknowledge(top)}
						>
							{t('workspace.alerts.acknowledge')}
						</Button>
						<Button
							type="button"
							variant="outline"
							className={cn(ACTION, style.secondary)}
							onClick={show}
						>
							<LocateFixed aria-hidden />
							{t('workspace.alerts.phone.show')}
						</Button>
						<LiftButton className={style.secondary} alerts={alerts} alert={top} />
					</div>
				</div>
			)}
			<AlertLiftDialog alerts={alerts} />
			<PhoneAlertsDialog
				{...props}
				open={listOpen}
				onOpenChange={setListOpen}
				enabled
				onShowOnMap={showOnMap}
			/>
		</section>
	)
}

function LiftButton({
	className,
	alerts,
	alert,
}: {
	className: string
	alerts: ReturnType<typeof useOperationAlerts>
	alert: AlertRow
}) {
	const { t } = useTranslation()
	return (
		<Button
			type="button"
			variant="outline"
			className={cn(ACTION, 'shrink-0', className)}
			disabled={alerts.busy}
			onClick={() => alerts.setLiftTarget(alert)}
		>
			{t('workspace.alerts.lift')}
		</Button>
	)
}

/**
 * An open Alerte sits above the workspace, on every tab: the desktop banner
 * from 768 px up, the phone's below. Here so the page keeps its size.
 */
export function WorkspaceAlertsBanner({
	compact,
	...props
}: { compact: boolean } & AlertsBannerProps) {
	return compact ? <PhoneAlertsBanner {...props} /> : <AlertsBanner {...props} />
}
