import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Alert } from './alert'

const TINTS = {
	warning: ['bg-amber-100', 'text-warning-foreground'],
	destructive: ['bg-red-100', 'text-red-700'],
	info: ['bg-warm-100', 'text-warm-900'],
} as const

// `border`, `border-2`, `border-l-4` are widths; anything else after `border-`
// names a colour. Variant prefixes (`dark:`) are covered too.
const BORDER_COLOUR = /(^|:)border-(?!([trblxy]-)?\d+$)(?![trblxy]$)/

function classesOf(variant: 'default' | keyof typeof TINTS): string[] {
	const { unmount } = render(<Alert variant={variant}>message</Alert>)
	const classes = screen.getByRole('alert').className.split(' ')
	unmount()
	return classes
}

describe('Alert', () => {
	it.each(['warning', 'destructive', 'info'] as const)(
		'renders %s as a tinted fill with dark text of the same tint',
		(variant) => {
			expect(classesOf(variant)).toEqual(expect.arrayContaining([...TINTS[variant]]))
		},
	)

	it.each(['warning', 'destructive', 'info'] as const)('gives %s no border at all', (variant) => {
		expect(classesOf(variant).filter((name) => /(^|:)border($|-)/.test(name))).toEqual([])
	})

	it('keeps default as a card with the neutral card border', () => {
		const classes = classesOf('default')
		expect(classes).toEqual(expect.arrayContaining(['border', 'bg-card', 'text-card-foreground']))
		expect(classes.filter((name) => BORDER_COLOUR.test(name))).toEqual([])
	})
})
