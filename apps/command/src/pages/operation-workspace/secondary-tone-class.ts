import type { SecondaryTone } from '@/lib/moyen-secondary-line'

// The colour of a Moyen's secondary facts by tone. `text-warning` (amber 500) reads
// at under 2:1 on a light card, amber 700 there.
export const TONE_CLASS: Record<SecondaryTone, string> = {
	muted: 'text-muted-foreground',
	warning: 'text-amber-700 dark:text-warning',
	danger: 'text-destructive',
}

// The Sortie en solo chip. On its grey, amber 700 still falls short of 4.5:1: a warning chip
// is amber itself.
export const CHIP_TONE_CLASS: Record<SecondaryTone, string> = {
	muted: 'bg-muted text-muted-foreground',
	warning: 'bg-amber-100 text-amber-900 dark:bg-muted dark:text-warning',
	danger: 'bg-muted text-destructive',
}
