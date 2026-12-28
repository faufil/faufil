import { useQuery } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { splitAlerts } from '../alert-presentation'
import type { AlertsBannerProps } from '../alerts-banner'
import type { useProvideOperationWorkspace } from '../workspace-context'
import { PhoneAlertsDialog } from './phone-alerts-dialog'
import { usePhoneShowOnMap } from './use-phone-show-on-map'

// The Alertes button of the phone's header: their number, and the full list,
// closed ones included. Shown to the same people as the desktop's (`enabled`).
export function PhoneAlertsButton({ ws }: { ws: ReturnType<typeof useProvideOperationWorkspace> }) {
	const { t } = useTranslation()
	const enabled = ws.canManageOps && !ws.isReadOnlyViewer
	const props: AlertsBannerProps = {
		operationId: ws.operationId,
		access: ws,
		assets: ws.assets ?? [],
		members: ws.members ?? [],
		onShowOnMap: ws.showOnMap,
	}
	const trpc = useTRPC()
	const [open, setOpen] = useState(false)
	const showOnMap = usePhoneShowOnMap(props.operationId, props.onShowOnMap)
	const { data } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId: props.operationId }),
		enabled,
	})
	if (!enabled) return null
	const count = splitAlerts(data ?? []).active.length

	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				aria-label={
					count > 0
						? `${t('workspace.alerts.button')}, ${t('workspace.alerts.openCount', { count })}`
						: t('workspace.alerts.button')
				}
				className="relative flex size-11 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<TriangleAlert className="size-6" aria-hidden />
				{count > 0 && (
					<span
						data-testid="alerts-open-count"
						aria-hidden
						className="absolute top-0.5 right-0.5 min-w-5 rounded-full bg-amber-700 px-1 text-center font-bold text-white text-xs leading-5"
					>
						{count}
					</span>
				)}
			</button>
			<PhoneAlertsDialog
				{...props}
				open={open}
				onOpenChange={setOpen}
				enabled={enabled}
				onShowOnMap={showOnMap}
			/>
		</>
	)
}
