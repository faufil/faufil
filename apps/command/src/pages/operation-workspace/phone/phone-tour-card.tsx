import { ArrowDown, ArrowUp, Lock, MoreHorizontal, Navigation, Pin } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { RoutingCard, RoutingPoint } from '../routing/routing-view'
import { useTourDraft } from '../routing/use-tour-draft'
import { PhoneTourMenu, type TourMenuActions } from './phone-tour-menu'

// One Tournée in the phone's Routage panel, as in the mockup: the Moyen's name,
// then its POI numbered, their state and planned time. « Réordonner » moves a POI with
// « Monter » and « Descendre », buttons a finger can hit.
export function PhoneTourCard({
	card,
	color,
	canManage,
	pending,
	formatTime,
	onReorder,
	onAdvance,
	...actions
}: Omit<TourMenuActions, 'onReorder'> & {
	card: RoutingCard
	color: string | undefined
	canManage: boolean
	pending: boolean
	formatTime: (time: number) => string
	onReorder: (stopIds: string[]) => void
	onAdvance: () => void
}) {
	const { t } = useTranslation()
	const [menuOpen, setMenuOpen] = useState(false)
	const { stops, rows, editing, draft, start, cancel, move } = useTourDraft(card)

	return (
		<section data-testid="tour-card" className="flex flex-col border-b pb-3 last:border-b-0">
			<div className="flex items-center gap-2 py-1 pl-4">
				<h3 className="min-w-0 flex-1 truncate text-lg font-semibold">{card.assetName}</h3>
				<button
					type="button"
					aria-label={t('workspace.routing.tourActions', { name: card.assetName })}
					className="flex size-11 items-center justify-center rounded-md text-muted-foreground active:bg-muted"
					onClick={() => setMenuOpen(true)}
				>
					<MoreHorizontal className="size-5" />
				</button>
			</div>
			<ol className="flex flex-col">
				{rows.map((point, index) => (
					<PointRow
						key={point.key}
						point={point}
						rank={index + 1}
						color={color}
						formatTime={formatTime}
						move={
							editing && point.stopId
								? {
										first: draft?.[0] === point.stopId,
										last: draft?.at(-1) === point.stopId,
										onMove: (delta) => move(point.stopId ?? '', delta),
									}
								: undefined
						}
					/>
				))}
			</ol>
			{editing && draft && (
				<div className="flex gap-2 px-4 pt-2">
					<Button variant="outline" className="h-11 flex-1" onClick={cancel}>
						{t('common.cancel')}
					</Button>
					<Button
						className="h-11 flex-1"
						disabled={pending}
						onClick={() => {
							onReorder(draft)
							cancel()
						}}
					>
						{t('workspace.routing.reorderDone')}
					</Button>
				</div>
			)}
			{canManage && card.canAdvance && card.paused && (
				<p className="px-4 pt-2 text-sm text-muted-foreground">
					{t('workspace.routing.pausedReason')}
				</p>
			)}
			{canManage && card.canAdvance && !editing && (
				<div className="px-4 pt-2">
					<Button
						variant="outline"
						className="h-11 w-full"
						disabled={pending || card.paused}
						onClick={onAdvance}
					>
						<Navigation className="size-4" />
						{t('workspace.routing.advance')}
					</Button>
				</div>
			)}
			{menuOpen && (
				<PhoneTourMenu
					card={card}
					stopCount={stops.length}
					canManage={canManage}
					actions={{ ...actions, onReorder: start }}
					onClose={() => setMenuOpen(false)}
				/>
			)}
		</section>
	)
}

function PointRow({
	point,
	rank,
	color,
	formatTime,
	move,
}: {
	point: RoutingPoint
	rank: number
	color: string | undefined
	formatTime: (time: number) => string
	move?: { first: boolean; last: boolean; onMove: (delta: -1 | 1) => void }
}) {
	const { t } = useTranslation()
	return (
		<li className="flex min-h-12 items-center gap-3 px-4 text-base">
			<span
				className="flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
				style={{ background: color }}
			>
				{rank}
			</span>
			<span className="min-w-0 flex-1 truncate">{point.name}</span>
			{point.enRoute && (
				<span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm text-muted-foreground">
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
				<span className="shrink-0 whitespace-nowrap text-right tabular-nums">
					{point.eta === null ? '—' : formatTime(point.eta)}
				</span>
			)}
		</li>
	)
}
