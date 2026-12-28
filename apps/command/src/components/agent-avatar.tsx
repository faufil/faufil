import { Bot } from 'lucide-react'

import { AGENT_TONE } from '@/components/agent-badge'
import { cn } from '@/lib/utils'

// An Agent's avatar: a robot where a person has a photo or initials.
export function AgentAvatar({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			data-testid="agent-avatar"
			className={cn(
				'flex size-8 shrink-0 items-center justify-center rounded-full',
				AGENT_TONE,
				className,
			)}
		>
			<Bot className="size-4" />
		</span>
	)
}
