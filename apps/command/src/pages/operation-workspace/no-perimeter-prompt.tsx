import { useQuery } from '@tanstack/react-query'
import { LocateFixed } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { buttonVariants } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { hasNothingToFrame } from './nothing-to-frame'
import { useSettingsAccess } from './parametres-access'
import { ParametresLink } from './parametres-link'
import { usePhoneMapBottomSpot } from './phone/phone-map-bottom-spot'
import { useOperationWorkspace } from './workspace-context'

// Over the map, a link to Paramètres › Zone et itinéraires for whoever may save the
// Périmètre (an Operation Admin on an open Opération, `useSettingsAccess('zone')`). Gone as
// soon as a Périmètre or a position exists.
export function NoPerimeterPrompt() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { operationId, operation } = useOperationWorkspace()
	const canDefine = useSettingsAccess('zone').canEdit
	// Same queries as the map's own: read from the cache it already fills.
	const positions = useQuery(trpc.position.listCurrent.queryOptions({ operationId }))
	const pois = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const perimeter = operation?.perimeter
	const spot = usePhoneMapBottomSpot() // above the phone panel, or aside during a gesture there
	if (!canDefine || spot.taken) return null
	if (!hasNothingToFrame({ perimeter, positions: positions.data, pois: pois.data })) return null
	return (
		<div
			className="pointer-events-none absolute bottom-10 left-1/2 z-20 -translate-x-1/2"
			style={spot.lift}
		>
			<Tooltip>
				<TooltipTrigger asChild>
					<ParametresLink
						operationId={operationId}
						section="zone"
						className={cn(buttonVariants({ size: 'sm' }), 'pointer-events-auto shadow-lg')}
					>
						<LocateFixed className="size-4" />
						{t('workspace.map.noPerimeter.action')}
					</ParametresLink>
				</TooltipTrigger>
				<TooltipContent>{t('workspace.map.noPerimeter.tooltip')}</TooltipContent>
			</Tooltip>
		</div>
	)
}
