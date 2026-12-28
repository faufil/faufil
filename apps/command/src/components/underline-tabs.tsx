import type * as React from 'react'

import { TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

// The underlined tabs of Personnes (Organisation) and Participants (Opération),
// each with its count in a chip.
export function UnderlineTabsList({ className, ...props }: React.ComponentProps<typeof TabsList>) {
	return (
		<TabsList
			className={cn(
				'h-auto w-full justify-start gap-2 rounded-none border-b bg-transparent p-0',
				className,
			)}
			{...props}
		/>
	)
}

export function UnderlineTabsTrigger({
	count,
	children,
	className,
	...props
}: React.ComponentProps<typeof TabsTrigger> & { count: number }) {
	return (
		<TabsTrigger
			className={cn(
				'flex-none rounded-none border-b-2 border-transparent px-3 py-2.5 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none',
				className,
			)}
			{...props}
		>
			{children}
			<span className="rounded-full bg-muted px-1.5 text-xs">{count}</span>
		</TabsTrigger>
	)
}
