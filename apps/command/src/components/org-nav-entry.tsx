import { Link } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'

import { NAV_ENTRY_ACTIVE_CLASS, NAV_ENTRY_CLASS, NavEntryBody } from '@/components/sidebar-nav'

export { NavGroup } from '@/components/sidebar-nav'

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
export function NavEntry({ organizationId, to, icon, label, trailing }: NavEntryProps) {
	return (
		<Link
			to={to}
			params={{ organizationId }}
			className={NAV_ENTRY_CLASS}
			activeProps={{ className: NAV_ENTRY_ACTIVE_CLASS }}
		>
			<NavEntryBody icon={icon} label={label} trailing={trailing} />
		</Link>
	)
}
