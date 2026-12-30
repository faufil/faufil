import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { PhoneMapMenu } from './phone/phone-map-menu'
import { usePhoneMap } from './phone/use-phone-map'
import { useMenuInView } from './use-menu-in-view'

type MapContextMenuProps = {
	testId: string
	x: number
	y: number
	summary?: ReactNode // On a phone, what the menu acts on
	children: ReactNode
}

// The right-click menus' shell: position kept on screen, the stopPropagation that keeps the
// opening click from the dismiss listener, the chrome. On a phone, a bottom panel.
export function MapContextMenu({ testId, x, y, summary, children }: MapContextMenuProps) {
	const phone = usePhoneMap()
	const place = useMenuInView(x, y)
	if (phone) return <PhoneMapMenu {...{ testId, summary, children }} />
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: only stops the outer dismiss-on-click handler from firing, not an action itself — the buttons inside are the real keyboard-reachable controls
		<div
			data-testid={testId}
			className="fixed z-50 flex w-max flex-col whitespace-nowrap rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
			ref={place.ref}
			style={place.style}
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

export function MapContextMenuItem(props: MapContextMenuItemProps) {
	const { onClick, destructive, className, children } = props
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
