import { cn } from '@/lib/utils'

import { useTouchTargets } from './touch-targets'

export interface SegmentOption<V> {
	value: V
	label: string
	testId?: string
}

/** One choice among a few, on one line. */
export function Segmented<V extends string | number>({
	label,
	options,
	value,
	onChange,
	className,
}: {
	label: string
	options: SegmentOption<V>[]
	value: V
	onChange: (value: V) => void
	className?: string
}) {
	const touch = useTouchTargets()
	return (
		// biome-ignore lint/a11y/useSemanticElements: a group of toggle buttons, not a form fieldset
		<div
			role="group"
			aria-label={label}
			className={cn('flex gap-px rounded-[9px] bg-muted p-[3px]', className)}
		>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={value === option.value}
					data-testid={option.testId}
					onClick={() => onChange(option.value)}
					className={cn(
						'flex-auto rounded-[7px] px-1 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
						touch ? 'h-11 text-sm' : 'h-7 text-xs',
						value === option.value
							? 'bg-popover font-bold shadow-sm dark:bg-foreground/15'
							: 'text-foreground/80 hover:text-foreground',
					)}
				>
					{option.label}
				</button>
			))}
		</div>
	)
}
