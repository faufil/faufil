import { MapPin } from 'lucide-react'

import { cn } from '@/lib/utils'

// The preview line of a fil, desktop and phone. A place sent alone reads as a pin and
// its name (maquette 1186, 06).
export function ThreadPreview({
	text,
	isLocation,
	unread,
	className,
}: {
	text: string
	isLocation: boolean
	unread: boolean
	className?: string
}) {
	return (
		<span
			className={cn(
				'flex min-w-0 items-center gap-1',
				unread ? 'text-foreground' : 'text-muted-foreground',
				className,
			)}
		>
			{isLocation && <MapPin className="size-[1.1em] shrink-0" aria-hidden />}
			<span className="truncate">{text}</span>
		</span>
	)
}
