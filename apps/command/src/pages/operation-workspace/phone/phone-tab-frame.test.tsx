import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { WorkspaceLayout } from './phone-layout'
import { PhoneTabFrame } from './phone-tab-frame'
import { type PhoneSheet, usePhoneSheet } from './use-phone-sheet'

// The panel over the map on a phone: three heights, by finger, by the handle
// and by keyboard. The area above the bottom bar is 600 px tall: low 118, medium 300, high 588.

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
	// jsdom lays nothing out: the area above the bottom bar says its height.
	vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
		this: HTMLElement,
	) {
		return this.dataset.testid === 'area' ? AREA : 0
	})
})
afterEach(() => vi.useRealTimers())

const AREA = 600
const HEIGHT_PX: Record<string, number> = {
	'118px': 118,
	'50%': 300,
	'calc(100% - 12px)': 588,
}

function renderFrame(layout: WorkspaceLayout = 'phone', segment = 'equipes') {
	const sheet = renderHook(() => usePhoneSheet())
	const current = () => sheet.result.current as PhoneSheet
	const view = render(
		<I18nextProvider i18n={i18n}>
			<div data-testid="area">
				<Frame layout={layout} segment={segment} sheet={current} />
			</div>
		</I18nextProvider>,
	)
	const area = screen.getByTestId('area')
	const frame = area.firstElementChild as HTMLDivElement
	// jsdom lays nothing out: the frame's height is read back from its own style.
	Object.defineProperty(frame, 'offsetHeight', {
		configurable: true,
		get: () => HEIGHT_PX[frame.style.height] ?? Number.parseInt(frame.style.height, 10),
	})
	const rerender = () =>
		view.rerender(
			<I18nextProvider i18n={i18n}>
				<div data-testid="area">
					<Frame layout={layout} segment={segment} sheet={current} />
				</div>
			</I18nextProvider>,
		)
	return { frame, sheet: current, rerender }
}

// Re-reads the hook's latest value on every render, as the workspace context would.
function Frame({
	layout,
	segment,
	sheet,
}: {
	layout: WorkspaceLayout
	segment: string
	sheet: () => PhoneSheet
}) {
	return (
		<PhoneTabFrame layout={layout} segment={segment} sheet={sheet()}>
			<div>
				<div>
					<h2>Pilotage</h2>
					<button type="button">Filtres</button>
				</div>
				<ul data-testid="list" style={{ overflowY: 'auto' }}>
					<li>Guet Justin</li>
				</ul>
			</div>
		</PhoneTabFrame>
	)
}

function drag(from: Element, moves: number[], { msPerMove = 100 } = {}) {
	vi.useFakeTimers({ toFake: ['Date'] })
	let now = 1_000_000
	vi.setSystemTime(now)
	fireEvent.pointerDown(from, { clientY: 500, isPrimary: true, button: 0, pointerId: 1 })
	let y = 500
	for (const next of moves) {
		now += msPerMove
		vi.setSystemTime(now)
		y = next
		fireEvent.pointerMove(from, { clientY: y, isPrimary: true, pointerId: 1 })
	}
	fireEvent.pointerUp(from, { clientY: y, isPrimary: true, pointerId: 1 })
}

describe('PhoneTabFrame', () => {
	it('opens at medium, with a handle that says its height', () => {
		const { frame } = renderFrame()
		expect(frame.style.height).toBe('50%')
		screen.getByRole('button', { name: 'Agrandir le panneau (à mi-hauteur)' })
	})

	it('goes through the three heights by a tap on the handle', async () => {
		const { frame, sheet, rerender } = renderFrame()
		const user = userEvent.setup()
		await user.click(screen.getByRole('button', { name: 'Agrandir le panneau (à mi-hauteur)' }))
		rerender()
		expect(sheet().sheetHeight).toBe('high')
		expect(frame.style.height).toBe('calc(100% - 12px)')
		const shrink = screen.getByRole('button', { name: 'Réduire le panneau (en plein écran)' })
		await user.click(shrink)
		rerender()
		expect(sheet().sheetHeight).toBe('low')
		expect(frame.style.height).toBe('118px')
	})

	it('goes through the three heights by keyboard', async () => {
		const { sheet, rerender } = renderFrame()
		const user = userEvent.setup()
		await user.tab()
		expect(document.activeElement).toBe(
			screen.getByRole('button', { name: 'Agrandir le panneau (à mi-hauteur)' }),
		)
		await user.keyboard('{Enter}')
		rerender()
		expect(sheet().sheetHeight).toBe('high')
		await user.keyboard(' ')
		rerender()
		expect(sheet().sheetHeight).toBe('low')
		await user.keyboard('{Enter}')
		rerender()
		expect(sheet().sheetHeight).toBe('medium')
	})

	it('follows the finger on the handle and settles at the nearest height', () => {
		const { frame, sheet, rerender } = renderFrame()
		const handle = screen.getByRole('button', { name: 'Agrandir le panneau (à mi-hauteur)' })
		// From 300 px, 250 px up, slowly: 550 px, nearest to high (588).
		drag(handle, [450, 400, 350, 300, 250], { msPerMove: 300 })
		// The click the browser sends on release is the drag's: it does not cycle the height.
		fireEvent.click(handle)
		rerender()
		expect(sheet().sheetHeight).toBe('high')
		expect(frame.style.height).toBe('calc(100% - 12px)')
		expect(frame.hasAttribute('data-dragging')).toBe(false)
	})

	it('drags by the title too', () => {
		const { sheet, rerender } = renderFrame()
		// From 300 px, 170 px down, slowly: 130 px, nearest to low.
		drag(screen.getByText('Pilotage'), [550, 600, 670], { msPerMove: 300 })
		rerender()
		expect(sheet().sheetHeight).toBe('low')
	})

	it('goes on to the next height after a quick swipe', () => {
		const { sheet, rerender } = renderFrame()
		// From 300 px, 60 px up in 40 ms: 1.5 px/ms, past the nearest height (medium).
		drag(screen.getByText('Pilotage'), [480, 440], { msPerMove: 20 })
		rerender()
		expect(sheet().sheetHeight).toBe('high')
	})

	it('leaves the list and the controls to themselves', () => {
		const { frame, sheet } = renderFrame()
		drag(screen.getByText('Guet Justin'), [300, 100])
		drag(screen.getByRole('button', { name: 'Filtres' }), [300, 100])
		expect(sheet().sheetHeight).toBe('medium')
		expect(frame.style.height).toBe('50%')
	})

	it('keeps the drag from moving what is under the panel, and the list from pulling the page', () => {
		const { frame } = renderFrame()
		expect(frame.className).toMatch(/\btouch-none\b/)
		expect(frame.className).toContain('**:overscroll-contain')
		expect(frame.className).toContain('motion-reduce:transition-none')
	})

	it('tells the map how much of it the panel covers', () => {
		const { sheet, rerender } = renderFrame()
		expect(sheet().mapInset).toBe(300)
		act(() => sheet().setSheetHeight('low'))
		rerender()
		expect(sheet().mapInset).toBe(118)
		// Hidden map: framed for medium, where « Localiser » brings the panel back.
		act(() => sheet().setSheetHeight('high'))
		rerender()
		expect(sheet().mapInset).toBe(300)
	})

	it('leaves the map as it is behind a full-screen tab', () => {
		const sheet = renderHook(() => usePhoneSheet())
		const tree = (segment: string) => (
			<I18nextProvider i18n={i18n}>
				<div data-testid="area">
					<PhoneTabFrame layout="phone" segment={segment} sheet={sheet.result.current}>
						<p>tab</p>
					</PhoneTabFrame>
				</div>
			</I18nextProvider>
		)
		const view = render(tree('equipes'))
		expect(sheet.result.current.mapInset).toBe(300)
		view.rerender(tree('messages'))
		expect(sheet.result.current.mapInset).toBe(300)
		view.rerender(tree('timeTravel'))
		expect(sheet.result.current.mapInset).toBe(0)
	})

	it('is a bare box on the desktop and for the full-screen tabs', () => {
		for (const [layout, segment] of [
			['desktop', 'equipes'],
			['phone', 'timeTravel'],
			['phone', 'messages'],
		] as const) {
			const { frame, sheet } = renderFrame(layout, segment)
			expect(frame.getAttribute('style')).toBeNull()
			expect(screen.queryByRole('button', { name: /panneau/ })).toBeNull()
			expect(sheet().mapInset).toBe(0)
			drag(screen.getByText('Pilotage'), [300, 100])
			expect(sheet().sheetHeight).toBe('medium')
			document.body.innerHTML = ''
		}
	})
})
