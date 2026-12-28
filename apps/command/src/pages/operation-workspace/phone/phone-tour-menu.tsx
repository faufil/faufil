import { ArrowUpDown, MapPin, Plus, Trash2 } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { RoutingCard } from '../routing/routing-view'

export interface TourMenuActions {
	onAddPois: () => void
	onReorder: () => void
	onCenter: () => void
	onDelete: () => void
}

// A Tournée's menu on a phone: the desktop's entries, from the bottom of
// the screen, one full-width row per entry.
export function PhoneTourMenu({
	card,
	stopCount,
	canManage,
	actions,
	onClose,
}: {
	card: RoutingCard
	stopCount: number
	canManage: boolean
	actions: TourMenuActions
	onClose: () => void
}) {
	const { t } = useTranslation()
	const then = (action: () => void) => () => {
		onClose()
		action()
	}
	return (
		<DialogPrimitive.Root open onOpenChange={(open) => (open ? null : onClose())}>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30" />
				<DialogPrimitive.Content
					data-testid="phone-tour-menu"
					className="fixed inset-x-0 bottom-0 z-50 flex max-h-[70dvh] flex-col overflow-y-auto rounded-t-xl bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-lg outline-none"
				>
					<DialogPrimitive.Title className="truncate border-b px-4 py-3 text-sm text-muted-foreground">
						{card.assetName}
					</DialogPrimitive.Title>
					<DialogPrimitive.Description className="sr-only">
						{t('workspace.routing.tourActions', { name: card.assetName })}
					</DialogPrimitive.Description>
					{canManage && (
						<Entry icon={Plus} disabled={card.paused} onClick={then(actions.onAddPois)}>
							{t('workspace.routing.addPois')}
						</Entry>
					)}
					{canManage && (
						<Entry icon={ArrowUpDown} disabled={stopCount < 2} onClick={then(actions.onReorder)}>
							{t('workspace.routing.reorder')}
						</Entry>
					)}
					<Entry icon={MapPin} onClick={then(actions.onCenter)}>
						{t('workspace.routing.center')}
					</Entry>
					{canManage && (
						<div className="border-t">
							<Entry
								icon={Trash2}
								destructive
								disabled={stopCount === 0}
								onClick={then(actions.onDelete)}
							>
								{t('workspace.routing.deleteTour')}
							</Entry>
							{stopCount > 0 && (
								<p className="px-4 pb-3 pl-12 text-sm text-muted-foreground">
									{t('workspace.routing.deleteTourHint', { count: stopCount })}
								</p>
							)}
						</div>
					)}
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	)
}

function Entry({
	icon: Icon,
	disabled,
	destructive,
	onClick,
	children,
}: {
	icon: ComponentType<{ className?: string }>
	disabled?: boolean
	destructive?: boolean
	onClick: () => void
	children: string
}) {
	return (
		<button
			type="button"
			disabled={disabled}
			onClick={onClick}
			className={cn(
				'flex min-h-12 w-full items-center gap-3 px-4 text-left text-base active:bg-muted disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
				destructive && 'text-destructive',
			)}
		>
			<Icon className={cn('size-5 shrink-0', !destructive && 'text-muted-foreground')} />
			{children}
		</button>
	)
}
