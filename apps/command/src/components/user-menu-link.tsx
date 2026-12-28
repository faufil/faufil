import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

import { DropdownMenuItem } from '@/components/ui/dropdown-menu'

// A page of the avatar menu as a real link: Cmd + clic opens it in a new browser tab.
export function UserMenuLink({
	to,
	icon: Icon,
	label,
}: {
	to: '/organizations' | '/my-operations' | '/instance-admin' | '/profile'
	icon: LucideIcon
	label: string
}) {
	return (
		<DropdownMenuItem asChild>
			<Link to={to}>
				<Icon />
				{label}
			</Link>
		</DropdownMenuItem>
	)
}
