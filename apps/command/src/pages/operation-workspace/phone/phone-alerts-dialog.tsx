import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { AlertDispatchSelect } from '../alert-dispatch-select'
import { type AlertRow, alertSeverity, splitAlerts } from '../alert-presentation'
import type { AlertsBannerProps } from '../alerts-banner'
import { useAlertAge } from '../use-alert-age'
import { useClosedAlertLabel } from '../use-closed-alert-label'
import { alertPoint } from '../use-operation-alerts'

const ROW = 'flex w-full items-center gap-3 border-b px-4 py-2 text-left min-h-15'
const TONE = { distress: 'text-red-700', doubt: 'text-warning-foreground', info: '' }

type PhoneAlertsDialogProps = AlertsBannerProps & {
	open: boolean
	onOpenChange: (open: boolean) => void
	enabled: boolean
}

// Every Alerte of the Operation on a phone, open then closed, full screen (the
// Dialog's phone layout). Touching an open one shows it on the map; « Dépêcher un Moyen » sits
// under it for Admin and Éditeur, as in the Moyen's sheet.
export function PhoneAlertsDialog({
	operationId,
	access,
	assets,
	members,
	onShowOnMap,
	open,
	onOpenChange,
	enabled,
}: PhoneAlertsDialogProps) {
	const { t } = useTranslation()
	const age = useAlertAge()
	const trpc = useTRPC()
	const closedLabel = useClosedAlertLabel(members)
	const { data } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled: enabled && open,
	})
	const { active, past } = splitAlerts(data ?? [])
	const assetName = (id: string) => assets.find((a) => a.id === id)?.name ?? '—'

	function show(alert: AlertRow) {
		onOpenChange(false)
		onShowOnMap(alert.assetId, alertPoint(alert))
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent aria-describedby={undefined} className="gap-0 p-0">
				<DialogTitle className="flex min-h-12 items-center px-4 font-heading font-semibold text-lg">
					{t('workspace.alerts.button')}
				</DialogTitle>
				<ul className="border-t">
					{active.map((alert) => (
						<li key={alert.id} data-testid="open-alert" className="border-b">
							<button type="button" onClick={() => show(alert)} className={cn(ROW, 'border-b-0')}>
								<TriangleAlert
									aria-hidden
									className={cn('size-5 shrink-0', TONE[alertSeverity(alert.cause)])}
								/>
								<span className="min-w-0 flex-1">
									<span className="block truncate font-bold text-base">
										{t(`workspace.alerts.cause.${alert.cause}`)}
									</span>
									<span className="block truncate text-muted-foreground text-sm">
										{assetName(alert.assetId)} ·{' '}
										{t('workspace.alerts.openSince', { since: age(alert.openedAt) })}
									</span>
								</span>
								<ChevronRight aria-hidden className="size-4 shrink-0" />
							</button>
							{access.canManageOps && (
								<div className="px-4 pb-3 pl-12">
									<AlertDispatchSelect
										operationId={operationId}
										targetAssetId={alert.assetId}
										assets={assets}
										onDispatched={() => show(alert)}
										className="h-11 w-full"
									/>
								</div>
							)}
						</li>
					))}
					{past.map((alert) => (
						<li key={alert.id} data-testid="past-alert" className={ROW}>
							<span aria-hidden className="size-2 shrink-0 rounded-full bg-muted-foreground/40" />
							<span className="min-w-0 flex-1">
								<span className="block truncate font-medium text-base">
									{t(`workspace.alerts.cause.${alert.cause}`)}
								</span>
								<span className="block truncate text-muted-foreground text-sm">
									{assetName(alert.assetId)} · {closedLabel(alert)}
								</span>
							</span>
						</li>
					))}
				</ul>
				{active.length === 0 && (
					<p className="px-4 py-5 text-base text-muted-foreground">
						{t('workspace.alerts.phone.none')}
					</p>
				)}
				<Link
					to="/operations/$operationId/journal"
					params={{ operationId }}
					onClick={() => onOpenChange(false)}
					className="flex min-h-12 items-center px-4 text-primary text-sm underline underline-offset-2"
				>
					{t('workspace.alerts.viewInJournal')}
				</Link>
			</DialogContent>
		</Dialog>
	)
}
