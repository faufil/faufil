import { MapPin, Reply } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// `onReply` null: the caller can't write in this fil. `onShowOnMap` null: no position.
export interface MessageActions {
	onReply: (() => void) | null
	onShowOnMap: (() => void) | null
}

type ActionButtonProps = { label: string; onClick: () => void; children: ReactNode }
function ActionButton({ label, onClick, children }: ActionButtonProps) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label={label}
					onClick={onClick}
					className="size-7 text-muted-foreground"
				>
					{children}
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	)
}

// Beside a received message, hidden until hovered or focused, always in the tab order.
export function MessageBubbleActions({ actions }: { actions: MessageActions }) {
	const { t } = useTranslation()
	return (
		<div
			data-bubble-actions
			className="flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
		>
			{actions.onReply ? (
				<ActionButton label={t('workspace.messages.reply')} onClick={actions.onReply}>
					<Reply className="size-4" />
				</ActionButton>
			) : null}
			{actions.onShowOnMap ? (
				<ActionButton label={t('workspace.messages.showOnMap')} onClick={actions.onShowOnMap}>
					<MapPin className="size-4" />
				</ActionButton>
			) : null}
		</div>
	)
}
