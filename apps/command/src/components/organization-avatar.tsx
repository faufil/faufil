import { cn } from '@/lib/utils'
import { AVATAR_BOX, type AvatarSize, OrganizationSigle } from './organization-sigle'

export function OrganizationAvatar({
	tag,
	logoUrl,
	size = 'md',
	className,
}: {
	tag: string
	logoUrl?: string | null
	size?: AvatarSize
	className?: string
}) {
	const box = cn(AVATAR_BOX[size], 'shrink-0', className)
	if (logoUrl) {
		return <img src={logoUrl} alt="" className={cn(box, 'border border-border object-cover')} />
	}
	return <OrganizationSigle tag={tag} small={size === 'sm'} className={box} />
}
