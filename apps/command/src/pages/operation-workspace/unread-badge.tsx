import { cn } from '@/lib/utils'

// The active-tab colours (primary tokens, so the dark theme follows), inverted
// while the tab is open. Red stays reserved for SOS and Alertes.
export function UnreadBadge({
	text,
	active,
	expanded,
}: { text: string; active: boolean; expanded: boolean }) {
	return (
		<span
			aria-hidden="true"
			data-testid="unread-badge"
			className={cn(
				'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-semibold text-xs leading-none',
				expanded ? 'ml-auto' : 'absolute -top-1 -right-1',
				active ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground',
			)}
		>
			{text}
		</span>
	)
}
