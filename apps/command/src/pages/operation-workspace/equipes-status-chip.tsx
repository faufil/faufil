import { cn } from '@/lib/utils'

export interface StatusChip {
	id: string
	label: string
	color: string
	count: number
}

// One toggle chip of the filter bar. Compact: dot + count only, the label
// moves to the tooltip and the accessible name.
export function StatusChipButton({
	chip,
	active,
	compact,
	onToggle,
}: {
	chip: StatusChip
	active: boolean
	compact: boolean
	onToggle: () => void
}) {
	return (
		<button
			type="button"
			aria-pressed={active}
			data-testid="status-chip"
			title={compact ? chip.label : undefined}
			aria-label={compact ? `${chip.count} ${chip.label}` : undefined}
			onClick={onToggle}
			className={cn(
				'flex items-center gap-1.5 rounded-full border text-xs',
				compact ? 'px-2 py-0.5' : 'px-2.5 py-1',
				!active && 'bg-background hover:bg-muted',
				active && 'text-white',
			)}
			style={active ? { backgroundColor: chip.color, borderColor: chip.color } : undefined}
		>
			<span
				aria-hidden
				className="size-2 rounded-full"
				style={{ backgroundColor: active ? '#fff' : chip.color }}
			/>
			<span className="font-semibold">{chip.count}</span>
			{!compact && <span>{chip.label}</span>}
		</button>
	)
}
