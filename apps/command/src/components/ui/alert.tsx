import { type VariantProps, cva } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

// A warning or a danger is a tinted fill, with dark text of the same
// tint and no border. In dark mode the tint is mixed into `--card` and the text
// takes the light shade. Icons inherit the text colour.
const alertVariants = cva('w-full rounded-lg px-4 py-3 text-sm', {
	variants: {
		variant: {
			// The one bordered variant: a neutral card, coloured by the base layer.
			default: 'border bg-card text-card-foreground',
			warning:
				'bg-amber-100 text-warning-foreground dark:bg-[color-mix(in_oklab,var(--amber-500)_15%,var(--card))] dark:text-amber-100',
			destructive:
				'bg-red-100 text-red-700 dark:bg-[color-mix(in_oklab,var(--red-500)_15%,var(--card))] dark:text-red-100',
			// The only solid fill: a distress Alerte.
			sos: 'bg-red-700 text-white',
			info: 'bg-warm-100 text-warm-900 dark:bg-[color-mix(in_oklab,var(--warm-300)_15%,var(--card))] dark:text-warm-100',
		},
	},
	defaultVariants: {
		variant: 'default',
	},
})

function Alert({
	className,
	variant,
	...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
	return (
		<div
			data-slot="alert"
			role="alert"
			className={cn(alertVariants({ variant }), className)}
			{...props}
		/>
	)
}

export { Alert, alertVariants }
