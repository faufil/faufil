import type { ComponentType, ReactNode } from 'react'

// What an Organization's menu and the instance administration menu share: the
// look of an entry and of a group title. Each menu keeps its own links.
export const NAV_ENTRY_CLASS =
	'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted'
export const NAV_ENTRY_ACTIVE_CLASS = 'bg-primary/12 font-semibold text-primary'

export function NavEntryBody({
	icon: Icon,
	label,
	trailing,
}: {
	icon: ComponentType<{ className?: string }>
	label: string
	trailing?: ReactNode
}) {
	return (
		<>
			<Icon className="size-4 shrink-0 text-muted-foreground group-aria-[current=page]:text-primary" />
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{trailing !== undefined && (
				<span className="text-xs text-muted-foreground tabular-nums group-aria-[current=page]:text-primary">
					{trailing}
				</span>
			)}
		</>
	)
}

export function NavGroup({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="flex flex-col gap-0.5">
			<p className="font-heading px-2.5 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
				{title}
			</p>
			{children}
		</div>
	)
}
