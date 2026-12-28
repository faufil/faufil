import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { MapContextMenu, MapContextMenuItem } from './map-context-menu'

describe('MapContextMenu', () => {
	it('carries the testId and positions itself at x/y', () => {
		render(
			<MapContextMenu testId="poi-context-menu" x={10} y={20}>
				<span>item</span>
			</MapContextMenu>,
		)
		const menu = screen.getByTestId('poi-context-menu')
		expect(menu.style.left).toBe('10px')
		expect(menu.style.top).toBe('20px')
	})

	it('stops a click on the menu from bubbling to the window-level dismiss listener', () => {
		const windowClick = vi.fn()
		window.addEventListener('click', windowClick)
		render(
			<MapContextMenu testId="poi-context-menu" x={0} y={0}>
				<span>item</span>
			</MapContextMenu>,
		)
		fireEvent.click(screen.getByTestId('poi-context-menu'))
		expect(windowClick).not.toHaveBeenCalled()
		window.removeEventListener('click', windowClick)
	})
})

describe('MapContextMenuItem', () => {
	it('calls onClick when clicked', () => {
		const onClick = vi.fn()
		render(<MapContextMenuItem onClick={onClick}>Modifier</MapContextMenuItem>)
		fireEvent.click(screen.getByText('Modifier'))
		expect(onClick).toHaveBeenCalledOnce()
	})

	it('applies the destructive styling when asked', () => {
		render(
			<MapContextMenuItem onClick={vi.fn()} destructive>
				Supprimer
			</MapContextMenuItem>,
		)
		expect(screen.getByText('Supprimer').className).toContain('text-destructive')
	})

	it('defaults to the plain hover styling', () => {
		render(<MapContextMenuItem onClick={vi.fn()}>Modifier</MapContextMenuItem>)
		expect(screen.getByText('Modifier').className).toContain('hover:bg-accent')
	})
})
