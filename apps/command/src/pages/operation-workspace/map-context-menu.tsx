import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { PhoneMapMenu } from './phone/phone-map-menu'
import { usePhoneMap } from './phone/use-phone-map'

type MapContextMenuProps = {
	testId: string
	x: number
	y: number
	summary?: ReactNode // On a phone, what the menu acts on
	children: ReactNode
}

// The map's five right-click menus' shell: position, the stopPropagation that keeps the
// opening click from the dismiss listener, the chrome. On a phone, a bottom panel.
export function MapContextMenu({ testId, x, y, summary, children }: MapContextMenuProps) {
	const phone = usePhoneMap()
	if (phone) return <PhoneMapMenu {...{ testId, summary, children }} />
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: only stops the outer dismiss-on-click handler from firing, not an action itself — the buttons inside are the real keyboard-reachable controls
		<div
			data-testid={testId}
			className="fixed z-50 flex flex-col rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
			style={{ left: x, top: y }}
			onClick={(event) => event.stopPropagation()}
		>
			{children}
		</div>
	)
}

type MapContextMenuItemProps = {
	onClick: () => void
	destructive?: boolean
	className?: string
	children: ReactNode
}

export function MapContextMenuItem({
	onClick,
	destructive,
	className,
	children,
}: MapContextMenuItemProps) {
	return (
		<button
			type="button"
			className={cn(
				'rounded-md px-2 py-1 text-left',
				destructive ? 'text-destructive hover:bg-destructive/10' : 'hover:bg-accent',
				className,
			)}
			onClick={onClick}
		>
			{children}
		</button>
	)
}
