import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { type ReactNode, useRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'

import type { MeasureEntries } from './map-measure/measure-entries'
import { SelectionBar } from './selection-bar'
import { useBarFit } from './selection-bar-hooks'
import { SelectionMeasureItems } from './selection-bar-measure'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const wrap = (node: ReactNode) => <I18nextProvider i18n={i18n}>{node}</I18nextProvider>

function entries(overrides: Partial<MeasureEntries> = {}): MeasureEntries {
	return {
		...{ available: true, measureFrom: vi.fn(), nearestTo: vi.fn(), accessOf: vi.fn() },
		...{ betweenAmong: vi.fn(), hasArea: (id: string) => id !== 'drone', ...overrides },
	}
}

const bar = (selected: string[], measure?: MeasureEntries) =>
	render(
		wrap(
			<SelectionBar
				selectedAssetIds={new Set(selected)}
				onClearSelection={vi.fn()}
				onSendToPoi={vi.fn()}
				measure={measure}
			/>,
		),
	)

describe('« Mesurer » and « Zone d’accès » in the selection bar', () => {
	it('open « Entre moyens » among the Moyens selected, and their access zones', () => {
		const value = entries()
		bar(['a', 'b', 'c'], value)
		fireEvent.click(screen.getByTestId('selection-bar-measure'))
		expect(value.betweenAmong).toHaveBeenCalledWith(['a', 'b', 'c'])
		fireEvent.click(screen.getByTestId('selection-bar-access'))
		expect(value.accessOf).toHaveBeenCalledWith(['a', 'b', 'c'])
	})

	it('greys « Zone d’accès » when only drones or boats are selected', () => {
		bar(['drone'], entries())
		expect(screen.getByTestId('selection-bar-access').hasAttribute('disabled')).toBe(true)
		expect(screen.getByTestId('selection-bar-measure').hasAttribute('disabled')).toBe(false)
	})

	it('are absent where « Mesurer » is not offered', () => {
		bar(['a'], entries({ available: false }))
		expect(screen.queryByTestId('selection-bar-measure')).toBeNull()
		expect(screen.queryByTestId('selection-bar-access')).toBeNull()
	})

	it('go into « ⋯ » as menu entries', () => {
		const value = entries()
		render(
			wrap(
				<DropdownMenu open>
					<DropdownMenuContent>
						<SelectionMeasureItems measure={value} assetIds={['a', 'drone']} />
					</DropdownMenuContent>
				</DropdownMenu>,
			),
		)
		fireEvent.click(screen.getByRole('menuitem', { name: 'Mesurer' }))
		expect(value.betweenAmong).toHaveBeenCalledWith(['a', 'drone'])
	})
})

// A bar of three 100 px items, then « measure » 2 x 80, « locate » 2 x 60, « status » 50, gaps
// of 8 px, no padding.
function Harness({ room }: { room: number }) {
	const ref = useRef<HTMLDivElement>(null)
	const folded = useBarFit(ref, true)
	const group = (name: string, widths: number[], at: number) =>
		folded <= at &&
		widths.map((w, n) => <span key={['a', 'b'][n]} data-bar-fit={name} data-width={w} />)
	return (
		<div
			ref={(node) => {
				if (node) Object.defineProperty(node, 'clientWidth', { value: room, configurable: true })
			}}
		>
			<div ref={ref} data-testid="bar" style={{ columnGap: '8px' }}>
				{[1, 2, 3].map((n) => (
					<span key={n} data-width="100" />
				))}
				{group('measure', [80, 80], 0)}
				{group('locate', [60, 60], 1)}
				{group('status', [50], 2)}
			</div>
			<output>{folded}</output>
		</div>
	)
}

describe('useBarFit', () => {
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return { width: Number(this.getAttribute('data-width') ?? 0) } as DOMRect
	})
	const folded = () => screen.getByRole('status').textContent

	// 3 x 100 + 2 x 8 = 316; measure 176, locate 136, status 58; plus the bar's 32 px inset.
	it('keeps every action in the bar when it holds on one line', () => {
		render(<Harness room={316 + 176 + 136 + 58 + 32} />)
		expect(folded()).toBe('0')
	})

	it('moves « Mesurer » and « Zone d’accès » into « ⋯ » first, and stays so', () => {
		const view = render(<Harness room={316 + 176 + 136 + 58 + 31} />)
		expect(folded()).toBe('1')
		view.rerender(<Harness room={316 + 176 + 136 + 58 + 31} />)
		expect(folded()).toBe('1')
	})

	it('then « Annuler la destination » and « Cadrer », then « Statut »', () => {
		render(<Harness room={316 + 58 + 32} />)
		expect(folded()).toBe('2')
	})

	it('folds everything it can when even that is too wide', () => {
		render(<Harness room={316} />)
		expect(folded()).toBe('3')
	})
})
