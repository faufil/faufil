import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { alertVariants } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { type AlertRow, splitAlerts } from './alert-presentation'
import { useAlertAge } from './use-alert-age'
import { useClosedAlertLabel } from './use-closed-alert-label'
import type { MapPoint } from './use-map-locate'

interface AlertsHistoryButtonProps {
	operationId: string
	enabled: boolean
	assets: { id: string; name: string }[]
	members: { userId: string; userName: string }[]
	onShowOnMap: (assetId: string, point: MapPoint | null) => void
}

const ROW = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs'

// Every Alerte of the Operation, open then closed, from its header. The banner
// keeps the register live (`alert.changed`), this only reads it.
export function AlertsHistoryButton({
	operationId,
	enabled,
	assets,
	members,
	onShowOnMap,
}: AlertsHistoryButtonProps) {
	const { t } = useTranslation()
	const age = useAlertAge()
	const closedLabel = useClosedAlertLabel(members)
	const trpc = useTRPC()
	const [open, setOpen] = useState(false)
	const { data } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled,
	})

	if (!enabled || !data || data.length === 0) return null
	const { active, past } = splitAlerts(data)

	const assetName = (id: string) => assets.find((a) => a.id === id)?.name ?? '—'

	function showAlert(alert: AlertRow) {
		setOpen(false)
		onShowOnMap(
			alert.assetId,
			alert.lastLat !== null && alert.lastLon !== null
				? { lat: alert.lastLat, lon: alert.lastLon }
				: null,
		)
	}

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button type="button" variant="outline" size="sm" className="rounded-full">
					<TriangleAlert aria-hidden />
					{t('workspace.alerts.button')}
					{active.length > 0 && (
						<span
							data-testid="alerts-open-count"
							className="min-w-4 rounded-full bg-amber-700 px-1 text-[0.7rem] text-white leading-4"
						>
							{active.length}
						</span>
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-label={t('workspace.alerts.button')}
				className="flex max-h-[70vh] w-[27rem] flex-col gap-1"
			>
				<div className="flex items-baseline justify-between px-2 pb-1">
					<span className="font-semibold text-sm">{t('workspace.alerts.button')}</span>
					<span className="text-muted-foreground text-xs">
						{t('workspace.alerts.openCount', { count: active.length })} ·{' '}
						{t('workspace.alerts.closedCount', { count: past.length })}
					</span>
				</div>
				<ul className="flex min-h-0 flex-col gap-1 overflow-y-auto">
					{active.map((alert) => (
						<li key={alert.id} data-testid="open-alert">
							<button
								type="button"
								onClick={() => showAlert(alert)}
								className={cn(
									alertVariants({ variant: alert.cause === 'sos' ? 'destructive' : 'warning' }),
									ROW,
								)}
							>
								<span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
								<span className="font-semibold">{t(`workspace.alerts.cause.${alert.cause}`)}</span>
								<span>{assetName(alert.assetId)}</span>
								<span className="ml-auto">
									{t('workspace.alerts.openSince', { since: age(alert.openedAt) })}
								</span>
							</button>
						</li>
					))}
					{past.map((alert) => (
						<li key={alert.id} data-testid="past-alert" className={ROW}>
							<span aria-hidden className="size-2 shrink-0 rounded-full bg-muted-foreground/40" />
							<span className="font-medium">{t(`workspace.alerts.cause.${alert.cause}`)}</span>
							<span>{assetName(alert.assetId)}</span>
							<span className="ml-auto text-muted-foreground">{closedLabel(alert)}</span>
						</li>
					))}
				</ul>
				<div className="border-t px-2 pt-2">
					<Link
						to="/operations/$operationId/journal"
						params={{ operationId }}
						onClick={() => setOpen(false)}
						className="text-primary text-xs underline underline-offset-2"
					>
						{t('workspace.alerts.viewInJournal')}
					</Link>
				</div>
			</PopoverContent>
		</Popover>
	)
}
