import { statusBadgeColors } from '@faufil/design-tokens'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Badge } from '@/components/ui/badge'

import { STATUS_BADGE_CLASS, statusChip, statusText } from './status-badge-style'

function badge(color: string): HTMLElement {
	render(<Badge {...statusChip(color, 'text-[10px]')}>Disponible</Badge>)
	return screen.getByText('Disponible')
}

describe('statusChip', () => {
	it("replaces the Badge's own colors with the status colors of both themes", () => {
		const element = badge('#15803d')
		const classes = element.className.split(' ')
		expect(classes).not.toContain('bg-primary')
		expect(classes).not.toContain('text-primary-foreground')
		for (const name of STATUS_BADGE_CLASS.split(' ')) expect(classes).toContain(name)
		expect(classes).toContain('text-[10px]')

		const { light, dark } = statusBadgeColors('#15803d')
		expect(element.style.getPropertyValue('--status-fg')).toBe(light.text)
		expect(element.style.getPropertyValue('--status-bg')).toBe(light.background)
		expect(element.style.getPropertyValue('--status-fg-dark')).toBe(dark.text)
		expect(element.style.getPropertyValue('--status-bg-dark')).toBe(dark.background)
	})

	it('reads a three-digit color as its six-digit form', () => {
		expect(statusChip('#f00').style).toEqual(statusChip('#ff0000').style)
	})

	it('shows a neutral chip for a color it cannot read', () => {
		const chip = statusChip('rebeccapurple')
		expect(chip.style).toBeUndefined()
		expect(chip.className).toBe('bg-muted text-foreground')
	})

	it('only colors the text for a status written on the card', () => {
		const text = statusText('#15803d', 'font-semibold')
		expect(text.className).toBe('font-semibold text-(--status-fg) dark:text-(--status-fg-dark)')
		expect(statusText(undefined, 'font-semibold')).toEqual({
			className: 'font-semibold',
			style: undefined,
		})
	})
})
