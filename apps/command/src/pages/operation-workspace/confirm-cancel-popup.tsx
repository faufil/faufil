import type { CSSProperties, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

type ConfirmCancelPopupProps = {
	// Positioning is the caller's job — a bottom-anchored toolbar (Zone vertex
	// edit) and a marker-drag popup (projected screen px via `style`) both reuse
	// this shell, they just supply different `className`/`style` combinations.
	className?: string
	style?: CSSProperties
	onConfirm: () => void
	onCancel: () => void
	// The drag-popup callers stop the click from bubbling to the window-level
	// dismiss-on-outside-click listener; the bottom-anchored one doesn't need to.
	onClick?: (event: MouseEvent<HTMLDivElement>) => void
}

// The three near-identical confirm/cancel popups this map used to render inline
// (Zone vertex edit, Moyen drag, POI drag) collapsed to this one
// shell: two buttons, primary "confirm" + plain "cancel", both i18n'd the same way.
export function ConfirmCancelPopup({
	className,
	style,
	onConfirm,
	onCancel,
	onClick,
}: ConfirmCancelPopupProps) {
	const { t } = useTranslation()
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: `onClick` here (when given) only stops the outer dismiss-on-click listener from firing, it isn't itself an action — the buttons inside are the real keyboard-reachable controls
		<div
			className={cn(
				'absolute z-50 flex gap-1 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10',
				className,
			)}
			style={style}
			onClick={onClick}
		>
			<button
				type="button"
				className="rounded-md bg-primary px-2 py-1 text-primary-foreground hover:opacity-90"
				onClick={onConfirm}
			>
				{t('common.confirm')}
			</button>
			<button type="button" className="rounded-md px-2 py-1 hover:bg-accent" onClick={onCancel}>
				{t('common.cancel')}
			</button>
		</div>
	)
}
