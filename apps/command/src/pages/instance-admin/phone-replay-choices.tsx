// A row of buttons where one is pressed: the speed and the zoom of the replay.
import { cn } from '@/lib/utils'

export function Choices<T extends string | number>({
	label,
	options,
	value,
	onChange,
	text,
}: {
	label: string
	options: readonly T[]
	value: T
	onChange: (value: T) => void
	text: (value: T) => string
}) {
	return (
		<fieldset className="flex gap-1 rounded-md bg-muted p-1 text-sm">
			<legend className="sr-only">{label}</legend>
			{options.map((option) => (
				<button
					key={option}
					type="button"
					aria-pressed={option === value}
					onClick={() => onChange(option)}
					className={cn(
						'rounded px-3 py-1 font-medium',
						option === value ? 'bg-background shadow-sm' : 'hover:bg-background/60',
					)}
				>
					{text(option)}
				</button>
			))}
		</fieldset>
	)
}
