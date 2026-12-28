import { cn } from '@/lib/utils'

// The brand signature of the navbar, the auth banner and the public link: a
// fixed brand element, no locale variance. It is now the validated Faufil
// logo (ball of yarn + "faufil", docs/design-refs/1717-logo-faufil/traits/, copied to
// public/ by scripts/generate-brand-assets.mjs) instead of the word set in Outfit.
// Three greens on a light background; the white version on the brand-green auth
// banner (`onPrimary`) and in the dark theme, where the dark green word would vanish.
const LIGHT = '/faufil-logo.svg'
const ON_DARK = '/faufil-logo-fond-sombre.svg'

export function FaufilLogo({
	variant = 'default',
	className,
}: {
	variant?: 'default' | 'onPrimary'
	className?: string
}) {
	const size = cn('h-7 w-auto', className)
	if (variant === 'onPrimary') return <img src={ON_DARK} alt="Faufil" className={size} />
	return (
		<>
			<img src={LIGHT} alt="Faufil" className={cn(size, 'dark:hidden')} />
			<img src={ON_DARK} alt="Faufil" className={cn(size, 'hidden dark:block')} />
		</>
	)
}
