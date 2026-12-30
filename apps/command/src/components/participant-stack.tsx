import { useTranslation } from 'react-i18next'

import { PersonAvatar } from '@/components/person-avatar'
import { cn } from '@/lib/utils'

export interface StackPerson {
	id: string
	name: string
	image: string | null
}

// A few faces overlapping, then the total. A screen reader hears « 18 participants » (or the
// `label` given) once: the faces are decorative, and the visible number is part of that sentence.
export function ParticipantStack({
	people,
	total,
	label: givenLabel,
	className,
}: { people: StackPerson[]; total: number; label?: string; className?: string }) {
	const { t } = useTranslation()
	const label = givenLabel ?? t('instanceAdmin.participants.count', { count: total })
	return (
		<span
			className={cn('flex items-center gap-2', className)}
			data-testid="participant-stack"
			role="img"
			aria-label={label}
			title={label}
		>
			{people.length > 0 && (
				<span className="flex shrink-0 items-center">
					{people.map((person, index) => (
						<span key={person.id} className={cn('flex', index > 0 && '-ml-2')}>
							<PersonAvatar
								name={person.name}
								image={person.image}
								size={24}
								className="box-content border-2 border-card"
							/>
						</span>
					))}
				</span>
			)}
			<span className="tabular-nums">{total}</span>
		</span>
	)
}
