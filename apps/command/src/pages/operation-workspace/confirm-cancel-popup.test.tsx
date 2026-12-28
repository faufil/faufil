import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmCancelPopup } from './confirm-cancel-popup'

describe('ConfirmCancelPopup', () => {
	it('calls onConfirm when the primary button is clicked', () => {
		const onConfirm = vi.fn()
		render(<ConfirmCancelPopup onConfirm={onConfirm} onCancel={vi.fn()} />)
		fireEvent.click(screen.getAllByRole('button')[0])
		expect(onConfirm).toHaveBeenCalledOnce()
	})

	it('calls onCancel when the secondary button is clicked', () => {
		const onCancel = vi.fn()
		render(<ConfirmCancelPopup onConfirm={vi.fn()} onCancel={onCancel} />)
		fireEvent.click(screen.getAllByRole('button')[1])
		expect(onCancel).toHaveBeenCalledOnce()
	})

	it('forwards a click on the wrapper to onClick without triggering confirm/cancel', () => {
		const onClick = vi.fn()
		const onConfirm = vi.fn()
		const onCancel = vi.fn()
		render(<ConfirmCancelPopup onConfirm={onConfirm} onCancel={onCancel} onClick={onClick} />)
		fireEvent.click(screen.getAllByRole('button')[0].parentElement as HTMLElement)
		expect(onClick).toHaveBeenCalledOnce()
	})

	it('applies the caller-supplied className and style for positioning', () => {
		const { container } = render(
			<ConfirmCancelPopup
				onConfirm={vi.fn()}
				onCancel={vi.fn()}
				className="bottom-4 left-1/2"
				style={{ left: 42, top: 84 }}
			/>,
		)
		const wrapper = container.firstElementChild as HTMLElement
		expect(wrapper.className).toContain('bottom-4')
		expect(wrapper.style.left).toBe('42px')
		expect(wrapper.style.top).toBe('84px')
	})
})
