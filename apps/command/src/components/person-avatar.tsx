import { useTranslation } from 'react-i18next'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getInitials } from '@/lib/get-initials'
import { cn } from '@/lib/utils'

// A person's round photo, or their initials in a circle of the same size when it
// is missing or does not load (Radix's fallback). Only ever a person: a Moyen keeps its icon.
const SIZE_CLASS = {
	20: 'size-5 text-[8px]',
	22: 'size-[22px] text-[9px]', // A Journal line
	24: 'size-6 text-[10px]',
	32: 'size-8 text-xs',
} as const

export type PersonAvatarSize = keyof typeof SIZE_CLASS

export function PersonAvatar({
	name,
	image,
	size = 32,
	className,
}: {
	name: string
	image: string | null | undefined
	size?: PersonAvatarSize
	className?: string
}) {
	return (
		<Avatar className={cn(SIZE_CLASS[size], className)} data-testid="person-avatar">
			{image && <AvatarImage src={image} alt="" className="object-cover" />}
			<AvatarFallback className="text-[length:inherit]">{getInitials(name)}</AvatarFallback>
		</Avatar>
	)
}

export interface CrewMember {
	id: string
	name: string
	image: string | null
}

const MAX_SHOWN = 3

// A Moyen's crew, stacked: one to three photos, or two then « +N ». The names are the tooltip
// and what a screen reader reads. Nothing at all for a Moyen without crew.
export function CrewAvatars({ crew, className }: { crew: CrewMember[]; className?: string }) {
	const { t } = useTranslation()
	if (crew.length === 0) return null
	const names = crew.map((member) => member.name).join(', ')
	const shown = crew.length > MAX_SHOWN ? MAX_SHOWN - 1 : crew.length
	const ring = 'box-content border-2 border-card'
	return (
		<span
			role="img"
			aria-label={t('workspace.equipes.crewNames', { names })}
			title={names}
			className={cn('flex shrink-0 items-center', className)}
			data-testid="crew-avatars"
		>
			{crew.slice(0, shown).map((member, index) => (
				<span
					key={member.id}
					data-testid="crew-avatar"
					className={cn('flex', index > 0 && '-ml-1.5')}
				>
					<PersonAvatar name={member.name} image={member.image} size={20} className={ring} />
				</span>
			))}
			{crew.length > shown && (
				<span
					data-testid="crew-avatars-more"
					className={cn(
						'-ml-1.5 flex size-5 items-center justify-center rounded-full bg-muted font-medium text-[9px] text-muted-foreground',
						ring,
					)}
				>
					+{crew.length - shown}
				</span>
			)}
		</span>
	)
}
