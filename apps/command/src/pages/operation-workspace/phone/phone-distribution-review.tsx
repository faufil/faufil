import { estimatedDuration } from '@faufil/domain'
import { formatDuration } from '@faufil/i18n'
import { ArrowDown, ArrowUp, ArrowUpDown, Lock, Map as MapIcon, Pin } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DistanceText } from '@/components/distance-text'
import { Button } from '@/components/ui/button'

import type { ProposalCard, ProposalPoint, ProposalView } from '../routing/distribution-selection'
import type { DistributionFlow } from '../routing/use-distribution-flow'
import { WarningBox } from '../routing/warning-box'

// Step 3 of « Nouveau routage » on a phone: the proposal by Moyen first, then
// what was left out and why. The map of the preview opens from a button. An
// order changes with « Monter » and « Descendre », where the desktop drags a handle.
export function PhoneDistributionReview({
	flow,
	view,
	onShowMap,
}: {
	flow: DistributionFlow
	view: ProposalView
	onShowMap: () => void
}) {
	const { t, i18n } = useTranslation()
	const formatTime = (time: number) =>
		new Date(time).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const badge = 'rounded-full bg-muted px-2.5 py-1 text-sm'
	const unknown = view.cards.some((card) => {
		const status = flow.ordering.orders.get(card.assetId)?.times.status
		return status !== undefined && status !== 'ok'
	})

	return (
		<div className="flex flex-col gap-3 px-4">
			<div className="flex flex-wrap items-center gap-2">
				<span className={badge}>
					{t('workspace.routing.distribution.moyenCount', { count: view.cards.length })} ·{' '}
					{t('workspace.routing.distribution.poiCount', { count: view.poiCount })}
				</span>
				{(view.estimatedEnd !== null || unknown) && (
					<span className={badge}>
						{t('workspace.routing.estimatedEnd', {
							time: view.estimatedEnd === null ? '—' : formatTime(view.estimatedEnd),
						})}
					</span>
				)}
				{view.distanceMeters !== null && (
					<DistanceText className={badge} meters={view.distanceMeters} />
				)}
				<span className={badge}>
					{t('workspace.routing.distribution.changeCount', { count: view.changeCount })}
				</span>
			</div>
			<Button variant="outline" className="h-11 text-base" onClick={onShowMap}>
				<MapIcon className="size-5" />
				{t('workspace.routing.phone.showMap')}
			</Button>

			{view.cards.map((card) => (
				<PhoneProposalCard
					key={card.assetId}
					card={card}
					color={flow.colors.get(card.assetId)}
					formatTime={formatTime}
					orderStatus={flow.ordering.orders.get(card.assetId)?.times.status ?? null}
					onReorder={(poiIds) => flow.ordering.reorder(card.assetId, poiIds)}
					onRestore={() => flow.ordering.restore(card.assetId)}
				/>
			))}

			<WarningBox
				title={t('workspace.routing.distribution.excluded', { count: view.excluded.length })}
				entries={view.excluded.map((entry) => ({
					key: entry.assetId,
					name: entry.name,
					reason: t(`workspace.routing.distribution.excludedReason.${entry.reason}`),
				}))}
			/>
			<WarningBox
				title={t('workspace.routing.distribution.unassigned', { count: view.unassigned.length })}
				entries={view.unassigned.map((entry) => ({
					key: entry.poiId,
					name: entry.name,
					reason: t(`workspace.routing.distribution.unassignedReason.${entry.reason}`),
				}))}
			/>
		</div>
	)
}

function PhoneProposalCard({
	card,
	color,
	formatTime,
	orderStatus,
	onReorder,
	onRestore,
}: {
	card: ProposalCard
	color: string | undefined
	formatTime: (time: number) => string
	orderStatus: 'pending' | 'ok' | 'failed' | null
	onReorder: (poiIds: string[]) => void
	onRestore: () => void
}) {
	const { t } = useTranslation()
	const [moving, setMoving] = useState(false)
	const head = card.points.filter((point) => point.enRoute)
	const stops = card.points.filter((point) => !point.enRoute)
	const keys = stops.map((point) => point.key)
	const move = (key: string, delta: -1 | 1) => {
		const from = keys.indexOf(key)
		const to = from + delta
		if (to < 0 || to >= keys.length) return
		const next = [...keys]
		next.splice(to, 0, ...next.splice(from, 1))
		onReorder(next)
	}

	return (
		<section data-testid="proposal" className="flex flex-col rounded-lg border py-1">
			<div className="flex items-center gap-2 py-1 pr-1 pl-3">
				<span
					aria-hidden="true"
					className="size-3 shrink-0 rounded-sm"
					style={{ background: color }}
				/>
				<h3 className="min-w-0 flex-1 truncate text-base font-semibold">{card.assetName}</h3>
				<span className="shrink-0 text-sm text-muted-foreground">
					{t('workspace.routing.distribution.poiCount', { count: card.points.length })}
					{card.durationSeconds !== null
						? ` · ${formatDuration(t, estimatedDuration(card.durationSeconds))}`
						: orderStatus !== null && ' · —'}
				</span>
				{stops.length > 1 && (
					<button
						type="button"
						aria-pressed={moving}
						aria-label={t('workspace.routing.reorder')}
						className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground active:bg-muted aria-pressed:bg-accent aria-pressed:text-foreground"
						onClick={() => setMoving(!moving)}
					>
						<ArrowUpDown className="size-5" />
					</button>
				)}
			</div>
			<ol>
				{[...head, ...stops].map((point, index) => (
					<ProposalRow
						key={point.key}
						point={point}
						rank={index + 1}
						color={color}
						formatTime={formatTime}
						move={
							moving && !point.enRoute
								? {
										first: keys[0] === point.key,
										last: keys.at(-1) === point.key,
										onMove: (delta) => move(point.key, delta),
									}
								: undefined
						}
					/>
				))}
			</ol>
			{orderStatus === 'failed' && (
				<p role="alert" className="px-3 text-sm text-destructive">
					{t('workspace.routing.distribution.orderTimesFailed')}
				</p>
			)}
			{orderStatus !== null && (
				<Button variant="link" className="h-11 self-start text-base" onClick={onRestore}>
					{t('workspace.routing.distribution.restoreOrder')}
				</Button>
			)}
		</section>
	)
}

function ProposalRow({
	point,
	rank,
	color,
	formatTime,
	move,
}: {
	point: ProposalPoint
	rank: number
	color: string | undefined
	formatTime: (time: number) => string
	move?: { first: boolean; last: boolean; onMove: (delta: -1 | 1) => void }
}) {
	const { t } = useTranslation()
	return (
		<li className="flex min-h-11 items-center gap-2.5 px-3">
			<span
				className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
				style={{ background: color }}
			>
				{rank}
			</span>
			<span className="min-w-0 flex-1 truncate">{point.name}</span>
			{point.enRoute && (
				<span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
					<Lock className="size-3.5" aria-hidden="true" />
					{t('workspace.routing.enRoute')}
				</span>
			)}
			{point.pinned && (
				<Pin
					className="size-4 shrink-0 text-muted-foreground"
					role="img"
					aria-label={t('workspace.routing.pinned')}
				/>
			)}
			{point.change && !move && (
				<span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs">
					{t(`workspace.routing.distribution.change.${point.change}`)}
				</span>
			)}
			{move ? (
				<span className="-mr-2 flex shrink-0">
					{([-1, 1] as const).map((delta) => (
						<button
							key={delta}
							type="button"
							disabled={delta === -1 ? move.first : move.last}
							className="flex size-11 items-center justify-center rounded-md text-muted-foreground active:bg-muted disabled:opacity-30"
							aria-label={t(
								delta === -1 ? 'workspace.routing.moveUp' : 'workspace.routing.moveDown',
								{ name: point.name },
							)}
							onClick={() => move.onMove(delta)}
						>
							{delta === -1 ? <ArrowUp className="size-5" /> : <ArrowDown className="size-5" />}
						</button>
					))}
				</span>
			) : (
				<span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground">
					{point.eta === null ? '—' : formatTime(point.eta)}
				</span>
			)}
		</li>
	)
}
