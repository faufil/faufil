import type { ComponentType } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import { OperationTabLink, type OperationTabTarget } from './operation-tab-link'
import { UnreadBadge } from './unread-badge'

// A tab is a link (Cmd + clic: a new browser tab); « Réduire » stays a toggle button.
type RailButtonProps = (
	| { link: OperationTabTarget; onClick?: never; pressed?: never }
	| { link?: never; onClick: () => void; pressed: boolean }
) & {
	icon: ComponentType<{ className?: string }>
	label: string
	// « Messages, 3 non lus » for assistive tech while the row still reads « Messages ».
	ariaLabel?: string
	active: boolean
	expanded: boolean
	// Already formatted ("3", "99+"); null renders nothing.
	badge?: string | null
}

export function RailButton({
	icon: Icon,
	label,
	ariaLabel = label,
	active,
	expanded,
	badge = null,
	...target
}: RailButtonProps) {
	const className = cn(
		'relative flex h-10 items-center gap-2 rounded-lg transition-colors',
		expanded ? 'w-full justify-start px-3' : 'w-10 justify-center',
		active
			? 'bg-primary text-primary-foreground'
			: 'text-muted-foreground hover:bg-muted hover:text-foreground',
	)
	const content = (
		<>
			<Icon className="size-5 shrink-0" />
			{expanded && <span className="truncate text-sm">{label}</span>}
			{badge && <UnreadBadge text={badge} active={active} expanded={expanded} />}
		</>
	)
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				{target.link ? (
					<OperationTabLink
						{...target.link}
						aria-label={ariaLabel}
						aria-current={active ? 'page' : undefined}
						className={className}
					>
						{content}
					</OperationTabLink>
				) : (
					<button
						type="button"
						aria-label={ariaLabel}
						aria-pressed={target.pressed}
						onClick={target.onClick}
						className={className}
					>
						{content}
					</button>
				)}
			</TooltipTrigger>
			<TooltipContent side="right">{ariaLabel}</TooltipContent>
		</Tooltip>
	)
}
