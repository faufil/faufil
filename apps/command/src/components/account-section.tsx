import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// One of the four rubriques of « Mon compte » (docs/design-refs/2280-parametrage,
// 09-mon-compte): a heading, an optional action beside it, then its cards. The `id` is the
// anchor the page's side menu scrolls to.
export function AccountSection({
	id,
	title,
	action,
	children,
}: {
	id: string
	title: string
	action?: ReactNode
	children: ReactNode
}) {
	return (
		<section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-4 flex-col gap-3">
			<div className="flex min-h-8 items-center justify-between gap-3">
				<h2 id={`${id}-title`} className="font-heading text-base font-medium">
					{title}
				</h2>
				{action}
			</div>
			{children}
		</section>
	)
}

// A card of rows, each a label with its control on the right, as in the design.
export function AccountRows({ children }: { children: ReactNode }) {
	return (
		<div data-slot="card" className="flex flex-col divide-y rounded-xl border bg-card">
			{children}
		</div>
	)
}

export function AccountRow({
	label,
	description,
	control,
	children,
	className,
}: {
	label: ReactNode
	description?: ReactNode
	control?: ReactNode
	children?: ReactNode
	className?: string
}) {
	return (
		<div className={cn('flex flex-col gap-3 px-5 py-3.5', className)}>
			<div className="flex items-center justify-between gap-4">
				<div className="flex min-w-0 flex-col gap-0.5">
					<span className="text-[15px] font-semibold">{label}</span>
					{description && <span className="text-sm text-muted-foreground">{description}</span>}
				</div>
				{control && <div className="flex shrink-0 items-center gap-2">{control}</div>}
			</div>
			{children}
		</div>
	)
}
