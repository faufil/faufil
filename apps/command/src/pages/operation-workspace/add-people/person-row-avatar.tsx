import { Mail } from 'lucide-react'

import { AgentAvatar } from '@/components/agent-avatar'
import { PersonAvatar } from '@/components/person-avatar'

import type { PersonRow } from './person-rows'

// A line of the window: the person's photo (initials when there is none or it does not
// load), an Agent's robot, or an envelope for an address without an account. Decorative.
export function PersonRowAvatar({ row }: { row: Pick<PersonRow, 'avatar' | 'title' | 'image'> }) {
	if (row.avatar === 'agent') return <AgentAvatar className="size-9" />
	if (row.avatar === 'initials') {
		return (
			<span aria-hidden className="flex shrink-0">
				<PersonAvatar name={row.title} image={row.image} className="size-9 text-xs font-semibold" />
			</span>
		)
	}
	return (
		<span
			aria-hidden
			className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted"
		>
			<Mail className="size-4" />
		</span>
	)
}
