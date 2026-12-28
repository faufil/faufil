import { Link } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'

export const ROOT = '/organizations/$organizationId'

interface NavEntryProps {
	organizationId: string
	to:
		| `${typeof ROOT}/operations`
		| `${typeof ROOT}/people`
		| `${typeof ROOT}/models/asset-types`
		| `${typeof ROOT}/models/poi-types`
		| `${typeof ROOT}/models/zone-types`
		| `${typeof ROOT}/models/statuses`
		| `${typeof ROOT}/models/reference-layers`
		| `${typeof ROOT}/hardware/trackers`
		| `${typeof ROOT}/identity`
		| `${typeof ROOT}/consumption`
		| `${typeof ROOT}/policies`
	icon: ComponentType<{ className?: string }>
	label: string
	trailing?: ReactNode
}

// Each entry is a TanStack Link, so highlight and screen can never diverge.
export function NavEntry({ organizationId, to, icon: Icon, label, trailing }: NavEntryProps) {
	return (
		<Link
			to={to}
			params={{ organizationId }}
			className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-muted"
			activeProps={{ className: 'bg-primary/12 font-semibold text-primary' }}
		>
			<Icon className="size-4 shrink-0 text-muted-foreground group-aria-[current=page]:text-primary" />
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{trailing !== undefined && (
				<span className="text-xs text-muted-foreground tabular-nums">{trailing}</span>
			)}
		</Link>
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
