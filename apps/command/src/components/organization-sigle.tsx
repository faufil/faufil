import { cn } from '@/lib/utils'

export type AvatarSize = 'sm' | 'md' | 'lg'

export const AVATAR_BOX: Record<AvatarSize, string> = {
	sm: 'size-6 rounded-md',
	md: 'size-8 rounded-lg',
	lg: 'size-11 rounded-lg',
}

const BASE =
	'flex items-center justify-center overflow-hidden bg-primary font-semibold text-primary-foreground'

/**
 * Lines of a sigle in the 24 px badge: up to three letters fit on one
 * line; a longer sigle is cut in two halves so no line wraps on its own.
 */
function smallSigleLines(tag: string): string[] {
	if (tag.length <= 3) return [tag]
	const half = Math.ceil(tag.length / 2)
	return [tag.slice(0, half), tag.slice(half)]
}

function smallSigleText(tag: string, lineCount: number): string {
	if (lineCount > 1) return 'text-[8px] leading-none'
	return tag.length > 2 ? 'text-[9px]' : 'text-[10px]'
}

/** An Organization's sigle in its badge, shown when it has no logo. */
export function OrganizationSigle({
	tag,
	small,
	className,
}: {
	tag: string
	small: boolean
	className: string
}) {
	if (small) {
		const lines = smallSigleLines(tag)
		return (
			<span
				aria-hidden="true"
				className={cn(
					className,
					BASE,
					'flex-col tracking-tight',
					smallSigleText(tag, lines.length),
				)}
			>
				{lines.map((line, i) => (
					<span key={i === 0 ? 'top' : 'bottom'} data-sigle-line>
						{line}
					</span>
				))}
			</span>
		)
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				className,
				BASE,
				// A sigle is never cut: the longer ones are set smaller.
				tag.length > 3 ? 'text-[9px] break-all leading-tight' : 'text-xs',
			)}
		>
			{tag}
		</span>
	)
}
