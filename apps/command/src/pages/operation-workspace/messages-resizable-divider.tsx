import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

interface MessagesResizableDividerProps {
	isDragging: boolean
	onPointerDown: (event: React.PointerEvent) => void
	onKeyDown: (event: React.KeyboardEvent) => void
	onDoubleClick: () => void
}

// The conversation|map poignée, purely presentational: the drag/keyboard/
// reset behaviour lives in use-resizable-conversation-width.ts, this is just the
// `role="separator"` hit target and its visual affordance.
export function MessagesResizableDivider({
	isDragging,
	onPointerDown,
	onKeyDown,
	onDoubleClick,
}: MessagesResizableDividerProps) {
	const { t } = useTranslation()
	return (
		// biome-ignore lint/a11y/useSemanticElements: a native <hr> can't be focusable, draggable, or keyboard-adjustable — this separator is all three (WAI-ARIA "separator" widget pattern), not a static rule.
		<div
			role="separator"
			aria-orientation="vertical"
			aria-label={t('workspace.messages.resizeHandle')}
			tabIndex={0}
			onPointerDown={onPointerDown}
			onKeyDown={onKeyDown}
			onDoubleClick={onDoubleClick}
			className={cn(
				'group flex w-1.5 shrink-0 cursor-col-resize items-center justify-center border-r bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
				isDragging && 'bg-primary/10',
			)}
		>
			<span
				className={cn(
					'h-8 w-0.5 rounded-full bg-border transition-colors group-hover:bg-primary/60',
					isDragging && 'bg-primary',
				)}
			/>
		</div>
	)
}
