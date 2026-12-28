import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// The dot stays at the end of the item before it, so a row that wraps on a phone never
// starts a line with a lone "·".
export function WithSeparator({
	children,
	className,
}: { children: ReactNode; className?: string }) {
	return (
		<span className={cn('flex items-center gap-3 whitespace-nowrap', className)}>
			{children}
			<span aria-hidden="true">·</span>
		</span>
	)
}
