import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	Lock,
	MapPin,
	MoreHorizontal,
	Navigation,
	Pin,
	Plus,
	Trash2,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

import type { RoutingCard, RoutingPoint } from './routing-view'
import { useTourDraft } from './use-tour-draft'

function MenuItem({
	icon: Icon,
	label,
	disabled,
	destructive,
	onClick,
}: {
	icon: ComponentType<{ className?: string }>
	label: string
	disabled?: boolean
	destructive?: boolean
	onClick?: () => void
}) {
	return (
		<button
			type="button"
			disabled={disabled}
			onClick={onClick}
			className={cn(
				'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-50',
				destructive && 'text-destructive',
			)}
		>
			<Icon className="size-4 shrink-0" />
			{label}
		</button>
	)
}

interface TourCardProps {
	card: RoutingCard
	color: string | undefined
	canManage: boolean
	pending: boolean
	formatTime: (time: number) => string
	onCenter: () => void
	onDelete: () => void
	onReorder: (stopIds: string[]) => void
	onAdvance: () => void
	onAddPois: () => void
}

export function TourCard({
	card,
	color,
	canManage,
	pending,
	formatTime,
	onCenter,
	onDelete,
	onReorder,
	onAdvance,
	onAddPois,
}: TourCardProps) {
	const { t } = useTranslation()
	const [menuOpen, setMenuOpen] = useState(false)
	const { stops, rows, editing, draft, start, cancel, move } = useTourDraft(card)

	function choose(action: () => void) {
		setMenuOpen(false)
		action()
	}

	return (
		<div className="flex flex-col gap-1 rounded-lg border px-2.5 py-2" data-testid="tour-card">
			<div className="flex items-center gap-2">
				<span className="size-3 shrink-0 rounded-sm" style={{ background: color }} />
				<span className="min-w-0 flex-1 truncate text-sm font-medium">{card.assetName}</span>
				<Popover open={menuOpen} onOpenChange={setMenuOpen}>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={t('workspace.routing.tourActions', { name: card.assetName })}
							className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted"
						>
							<MoreHorizontal className="size-4" />
						</button>
					</PopoverTrigger>
					<PopoverContent align="end" className="flex w-64 flex-col gap-0 p-1">
						{canManage && (
							<MenuItem
								icon={Plus}
								label={t('workspace.routing.addPois')}
								disabled={card.paused}
								onClick={() => choose(onAddPois)}
							/>
						)}
						{canManage && (
							<MenuItem
								icon={ArrowUpDown}
								label={t('workspace.routing.reorder')}
								disabled={stops.length < 2}
								onClick={() => choose(start)}
							/>
						)}
						<MenuItem
							icon={MapPin}
							label={t('workspace.routing.center')}
							onClick={() => choose(onCenter)}
						/>
						{canManage && (
							<>
								<div className="my-1 border-t" />
								<MenuItem
									icon={Trash2}
									label={t('workspace.routing.deleteTour')}
									destructive
									disabled={stops.length === 0}
									onClick={() => choose(onDelete)}
								/>
								{stops.length > 0 && (
									<p className="pr-2.5 pb-1.5 pl-8.5 text-xs text-muted-foreground">
										{t('workspace.routing.deleteTourHint', { count: stops.length })}
									</p>
								)}
							</>
						)}
					</PopoverContent>
				</Popover>
			</div>

			<ol className="flex flex-col">
				{rows.map((point, index) => (
					<PointRow
						key={point.key}
						point={point}
						rank={index + 1}
						color={color}
						formatTime={formatTime}
						onMove={editing && point.stopId ? move : undefined}
					/>
				))}
			</ol>

			{editing && draft && (
				<div className="flex justify-end gap-2">
					<Button size="sm" variant="outline" onClick={cancel}>
						{t('common.cancel')}
					</Button>
					<Button
						size="sm"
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
				<p className="text-xs text-muted-foreground">{t('workspace.routing.pausedReason')}</p>
			)}
			{canManage && card.canAdvance && !editing && (
				<Button size="sm" variant="outline" disabled={pending || card.paused} onClick={onAdvance}>
					<Navigation className="size-4" />
					{t('workspace.routing.advance')}
				</Button>
			)}
		</div>
	)
}

function PointRow({
	point,
	rank,
	color,
	formatTime,
	onMove,
}: {
	point: RoutingPoint
	rank: number
	color: string | undefined
	formatTime: (time: number) => string
	onMove?: (stopId: string, delta: -1 | 1) => void
}) {
	const { t } = useTranslation()
	return (
		<li className="flex h-6 items-center gap-2 text-sm">
			<span
				className="flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
				style={{ background: color }}
			>
				{rank}
			</span>
			<span className="min-w-0 flex-1 truncate">{point.name}</span>
			{point.enRoute && (
				<span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
					<Lock className="size-3" aria-hidden="true" />
					{t('workspace.routing.enRoute')}
				</span>
			)}
			{point.pinned && (
				<Pin
					className="size-3.5 text-muted-foreground"
					role="img"
					aria-label={t('workspace.routing.pinned')}
				/>
			)}
			{onMove && point.stopId ? (
				<span className="flex gap-1">
					{([-1, 1] as const).map((delta) => (
						<button
							key={delta}
							type="button"
							className="rounded p-0.5 text-muted-foreground hover:bg-muted"
							aria-label={t(
								delta === -1 ? 'workspace.routing.moveUp' : 'workspace.routing.moveDown',
								{
									name: point.name,
								},
							)}
							onClick={() => onMove(point.stopId ?? '', delta)}
						>
							{delta === -1 ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
						</button>
					))}
				</span>
			) : (
				<span className="min-w-11 shrink-0 whitespace-nowrap text-right text-xs text-muted-foreground">
					{point.eta === null ? '—' : formatTime(point.eta)}
				</span>
			)}
		</li>
	)
}
