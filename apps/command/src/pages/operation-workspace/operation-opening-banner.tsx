import { useQuery } from '@tanstack/react-query'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { Hourglass, Radio, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { OperationStatusChangeDialog } from '@/components/operation-status-change-dialog'
import { useTrialOpening } from '@/components/trial-opening-notice'
import { Button } from '@/components/ui/button'
import { useOperationStatusUpdate } from '@/components/use-operation-status-update'
import { useNow } from '@/hooks/use-now'
import {
	OPENED_BANNER_MS,
	PREPARING_REFETCH_MS,
	dismissOpenedBanner,
	isLiveReadingSinceOpening,
	isOpenedBannerDismissed,
	openingCoverage,
	showOpenedBanner,
} from '@/lib/operation-opening'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { TONES } from './operation-end-banner'
import type { useProvideOperationWorkspace } from './workspace-context'

type Workspace = ReturnType<typeof useProvideOperationWorkspace>

interface OperationOpeningBannerProps {
	ws: Workspace
	compact: boolean
}

// Under the Operation header (07-bandeaux): while it is in preparation, that the field's
// positions arrive at the opening; for an hour after it, how many Moyens send theirs.
// Neither in the Remontée dans le temps, nor on a closed Operation.
export function OperationOpeningBanner({ ws, compact }: OperationOpeningBannerProps) {
	const tab = useLocation({ select: (l) => l.pathname.split('/').pop() })
	const { operation } = ws
	if (!operation || tab === 'timeTravel') return null
	if (operation.status === 'PREPARING') {
		return <PreparingBanner ws={ws} compact={compact} />
	}
	if (operation.status === 'ACTIVE' && operation.activatedAt) {
		return <OpenedBanner ws={ws} activatedAt={operation.activatedAt} />
	}
	return null
}

const strong = { strong: <strong className="font-semibold" /> }

function PreparingBanner({ ws, compact }: OperationOpeningBannerProps) {
	const { t } = useTranslation()
	const canOpen = ws.isOperationAdmin && !ws.readOnly
	const [confirming, setConfirming] = useState(false)
	const trialOpening = useTrialOpening(ws.operationId, canOpen)
	const updateStatus = useOperationStatusUpdate(ws.operationId)
	const text = compact ? (
		<>
			<strong className="block font-semibold">
				{t('operations.openingBanner.preparingTitle')}
			</strong>
			{t(
				canOpen ? 'operations.openingBanner.preparingAdmin' : 'operations.openingBanner.preparing',
			)}
		</>
	) : (
		<Trans
			i18nKey={
				canOpen
					? 'operations.openingBanner.preparingAdminLine'
					: 'operations.openingBanner.preparingLine'
			}
			components={strong}
		/>
	)
	const action = canOpen ? (
		<>
			<Button className={cn(compact && 'h-11 w-full')} onClick={() => setConfirming(true)}>
				{t('operations.activateFromHeader')}
			</Button>
			<OperationStatusChangeDialog
				open={confirming}
				onOpenChange={setConfirming}
				transition={{ from: 'PREPARING', to: 'ACTIVE' }}
				isPending={updateStatus.isPending}
				trialOpening={trialOpening}
				onConfirm={() =>
					updateStatus.mutate(
						{ id: ws.operationId, status: 'ACTIVE' },
						{ onSuccess: () => setConfirming(false) },
					)
				}
			/>
		</>
	) : null
	return (
		<BannerFrame
			tone="warning"
			testId="operation-preparing-banner"
			compact={compact}
			icon={Hourglass}
		>
			{text}
			{action}
		</BannerFrame>
	)
}

function OpenedBanner({ ws, activatedAt }: { ws: Workspace; activatedAt: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const nowMs = useNow(15_000)
	const { operationId } = ws
	const [dismissed, setDismissed] = useState(() => isOpenedBannerDismissed(operationId))
	const input = { operationId }
	const recent = nowMs - new Date(activatedAt).getTime() < OPENED_BANNER_MS
	const { data: coverage } = useQuery(
		trpc.position.coverage.queryOptions(input, {
			enabled: !dismissed && recent,
			// A beacon linked or a Moyen added meanwhile: read again while it shows.
			refetchInterval: PREPARING_REFETCH_MS,
		}),
	)
	// The map's own query, which the live feed keeps current.
	const { data: positions } = useQuery(trpc.position.listCurrent.queryOptions(input))
	if (!coverage || !recent) return null
	const live = (positions ?? []).filter((p) => isLiveReadingSinceOpening(p, activatedAt))
	const counts = openingCoverage({
		assetIds: (ws.assets ?? []).map((asset) => asset.id),
		crewAssetIds: (ws.activeAssignments ?? []).map((assignment) => assignment.assetId),
		beaconAssetIds: coverage.beaconAssetIds,
		sendingAssetIds: [...coverage.sendingAssetIds, ...live.map((p) => p.assetId)],
	})
	if (!showOpenedBanner(counts, activatedAt, nowMs, dismissed)) return null

	const missing = counts.missingIds.length
	function showMissing() {
		ws.missingPositionFilter.show(counts.missingIds)
		navigate({
			to: '/operations/$operationId/equipes',
			params: { operationId },
			search: (prev) => prev,
		})
	}
	function dismiss() {
		dismissOpenedBanner(operationId)
		setDismissed(true)
	}
	return (
		<BannerFrame tone="done" testId="operation-opened-banner" compact={false} icon={Radio}>
			<Trans
				i18nKey="operations.openingBanner.opened"
				count={counts.sending}
				values={{ total: counts.total }}
				components={strong}
			/>
			<span className="flex shrink-0 items-center gap-2">
				<Button variant="outline" onClick={showMissing}>
					{t('operations.openingBanner.showMissing', { count: missing })}
				</Button>
				<Button variant="ghost" size="icon" aria-label={t('common.close')} onClick={dismiss}>
					<X aria-hidden="true" className="size-4" />
				</Button>
			</span>
		</BannerFrame>
	)
}

function BannerFrame({
	tone,
	testId,
	compact,
	icon: Icon,
	children,
}: {
	tone: keyof typeof TONES
	testId: string
	compact: boolean
	icon: typeof Hourglass
	children: [ReactNode, ReactNode]
}) {
	const [text, action] = children
	return (
		<output
			data-testid={testId}
			className={cn(
				'flex w-full gap-x-4 gap-y-3 border-b px-4 py-2.5',
				compact ? 'flex-col' : 'flex-wrap items-center justify-between',
				TONES[tone],
			)}
		>
			<p className={cn('flex gap-2.5 text-sm', compact ? 'items-start' : 'items-center')}>
				<Icon aria-hidden="true" className={cn('size-4 shrink-0', compact && 'mt-0.5')} />
				<span>{text}</span>
			</p>
			{action}
		</output>
	)
}
