import type { ComponentType } from 'react'

import { cn } from '@/lib/utils'

// The look of a tab of the bottom bar, shared by the workspace's bar and the
// public link's.
/** A tab of the bottom bar, at least 44 px high: also the public link's. */
export function phoneTabClass(isActive: boolean): string {
	return cn(
		'flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
		isActive ? 'font-semibold text-primary' : 'text-muted-foreground',
	)
}

export function PhoneTabFace({
	icon: Icon,
	label,
	isActive,
	badge = null,
}: {
	icon: ComponentType<{ className?: string }>
	label: string
	isActive: boolean
	badge?: string | null
}) {
	return (
		<>
			<span className={cn('relative rounded-full px-4 py-1', isActive && 'bg-primary/15')}>
				<Icon className="size-5" />
				{badge && (
					<span
						aria-hidden="true"
						className="absolute -top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 font-semibold text-primary-foreground text-xs leading-none"
					>
						{badge}
					</span>
				)}
			</span>
			<span>{label}</span>
		</>
	)
}
