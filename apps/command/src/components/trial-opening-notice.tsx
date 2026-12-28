import { TRIAL_OPERATION_DURATION_MS } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { Trans, useTranslation } from 'react-i18next'

import { useNow } from '@/hooks/use-now'
import { formatClockTime, formatLongDate, relativeDayName } from '@/lib/operation-planned-end'
import { useTRPC } from '@/lib/trpc'

// What the opening window of a trial Operation says (05-depart.png): when it will
// close by itself, and three lines on how ready it is. They inform, they never block.
export interface TrialOpening {
	assetCount: number
	joinedCount: number
	// Who joined plus the invitations still pending.
	invitedCount: number
	perimeterDefined: boolean
}

// Null unless the owning Organization is at the `TRIAL` Palier. Reads the same queries as
// the Operation workspace, so the window opens on what the screen already shows.
export function useTrialOpening(operationId: string, enabled: boolean): TrialOpening | null {
	const trpc = useTRPC()
	const input = { operationId }
	const on = { enabled }
	const { data: operation } = useQuery(trpc.operation.get.queryOptions({ id: operationId }, on))
	const organizationId = operation?.owningOrganizationId ?? ''
	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions(
			{ id: organizationId },
			{ enabled: enabled && !!organizationId },
		),
	)
	const trial = enabled && organization?.tier === 'TRIAL'
	const { data: assets } = useQuery(trpc.asset.list.queryOptions(input, { enabled: trial }))
	const { data: members } = useQuery(
		trpc.operationMember.list.queryOptions(input, { enabled: trial }),
	)
	const { data: invitations } = useQuery(
		trpc.operationInvitation.list.queryOptions(input, { enabled: trial }),
	)
	if (!trial || !operation) return null
	const joinedCount = members?.length ?? 0
	return {
		assetCount: assets?.length ?? 0,
		joinedCount,
		invitedCount: joinedCount + (invitations?.length ?? 0),
		perimeterDefined: operation.perimeter !== null,
	}
}

const strong = { strong: <strong className="font-semibold text-foreground" /> }

// The planned end is the click plus 24 hours, as the server stamps it (`activatedAt` + 24 h),
// so the hour moves on while the window stays open.
export function TrialOpeningNotice({ opening }: { opening: TrialOpening }) {
	const { t, i18n } = useTranslation()
	const nowMs = useNow(15_000)
	const end = new Date(nowMs + TRIAL_OPERATION_DURATION_MS)
	const language = i18n.language
	const when = [relativeDayName(end, new Date(nowMs), language), formatLongDate(end, language)]
		.filter(Boolean)
		.join(', ')
	const rows = [
		[t('operations.trialOpening.assets'), String(opening.assetCount)],
		[
			t('operations.trialOpening.people'),
			t('operations.trialOpening.peopleValue', {
				joined: opening.joinedCount,
				count: opening.invitedCount,
			}),
		],
		[
			t('operations.trialOpening.offlineArea'),
			t(
				opening.perimeterDefined
					? 'operations.trialOpening.areaSet'
					: 'operations.trialOpening.areaUnset',
			),
		],
	]
	return (
		<div className="flex flex-col gap-4 text-sm" data-testid="trial-opening-notice">
			<p className="text-muted-foreground">
				<Trans
					i18nKey="operations.trialOpening.end"
					values={{ when, time: formatClockTime(end, language) }}
					components={strong}
				/>
			</p>
			<dl className="divide-y border-y">
				{rows.map(([label, value]) => (
					<div key={label} className="flex items-center justify-between gap-4 py-2">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="font-semibold">{value}</dd>
					</div>
				))}
			</dl>
		</div>
	)
}
