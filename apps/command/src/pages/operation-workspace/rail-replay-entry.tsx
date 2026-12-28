import { useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { RailButton } from './rail-button'

// The Rejeu sits apart from the live tabs, at the bottom of the rail under a
// small « Analyse » heading (a rule when the rail is collapsed), above Paramètres.
// Still work in progress: nothing renders without the flag.
export function RailReplayEntry({
	operationId,
	active,
	expanded,
}: {
	operationId: string
	active: boolean
	expanded: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: experimental } = useQuery(trpc.instanceAdmin.amExperimental.queryOptions())
	if (!experimental?.experimental) return null
	return (
		<>
			{expanded ? (
				<span className="font-heading px-3 pt-2 pb-1 font-semibold text-muted-foreground text-xs uppercase tracking-wide">
					{t('workspace.rail.analysis')}
				</span>
			) : (
				<div className="my-1 w-8 border-t" />
			)}
			<RailButton
				icon={History}
				label={t('workspace.tabs.timeTravel')}
				active={active}
				expanded={expanded}
				link={{ operationId, tab: 'timeTravel' }}
			/>
			<div className="my-1 w-full border-t" />
		</>
	)
}
