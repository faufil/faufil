import { cn } from '@/lib/utils'

// « ● Actif » / « ● Désactivé »: the État column of the Agents, Applications and API keys
// lists. The word says the state; the dot only repeats it.
export function StateDot({ on, label }: { on: boolean; label: string }) {
	return (
		<span className="flex items-center gap-2 whitespace-nowrap">
			<span
				aria-hidden
				className={cn('size-2 shrink-0 rounded-full', on ? 'bg-primary' : 'bg-muted-foreground')}
			/>
			{label}
		</span>
	)
}
