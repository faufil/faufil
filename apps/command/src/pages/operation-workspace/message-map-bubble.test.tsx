import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MessageMapBubble, type MessageMapBubbleProps } from './message-map-bubble'
import { formatMessageTime } from './messages-panel-helpers'

const CREATED_AT = '2026-12-22T10:23:00.000Z'

function props(overrides: Partial<MessageMapBubbleProps> = {}): MessageMapBubbleProps {
	return {
		message: {
			id: 'm1',
			text: 'Rue Rabelais fermée, on passe par Mazenod.',
			urgent: false,
			createdAt: CREATED_AT,
			capturedAt: CREATED_AT,
		},
		assetName: 'Twingo',
		placement: 'anchored',
		othersCount: 0,
		cycle: 1,
		elapsedMs: 0,
		held: false,
		onHold: vi.fn(),
		onRelease: vi.fn(),
		onClose: vi.fn(),
		onOpenThread: vi.fn(),
		onReply: vi.fn(),
		...overrides,
	}
}

const bubble = () => screen.getByTestId('message-map-bubble')
const progress = () => screen.getByTestId('message-map-bubble-progress')
// No I18nextProvider here: `i18n.language` is undefined, so the runtime's locale applies.
const RUNTIME_LOCALE = Intl.DateTimeFormat().resolvedOptions().locale
const time = formatMessageTime(CREATED_AT, RUNTIME_LOCALE)

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('MessageMapBubble', () => {
	it('is announced without taking the focus', () => {
		render(<MessageMapBubble {...props()} />)
		expect(screen.getByRole('status')).toBe(bubble())
		expect(document.activeElement).toBe(document.body)
	})

	it('shows the Moyen, the time and the text, without the croix or « Répondre » at rest', () => {
		render(<MessageMapBubble {...props()} />)
		expect(screen.getByText('Twingo')).not.toBeNull()
		expect(screen.getByText(time)).not.toBeNull()
		expect(screen.getByText('Rue Rabelais fermée, on passe par Mazenod.')).not.toBeNull()
		expect(screen.queryByRole('button', { name: 'workspace.messages.close' })).toBeNull()
		expect(screen.queryByText('workspace.messages.reply')).toBeNull()
	})

	it('says why it is docked', () => {
		const { rerender } = render(<MessageMapBubble {...props({ placement: 'noPosition' })} />)
		expect(screen.getByText(`${time} · workspace.messages.noPosition`)).not.toBeNull()
		rerender(<MessageMapBubble {...props({ placement: 'outOfView' })} />)
		expect(screen.getByText(`${time} · workspace.messages.outOfView`)).not.toBeNull()
	})

	it('gives the position time when it is more than 5 minutes older than the message', () => {
		const message = { ...props().message, capturedAt: '2026-12-22T10:09:00.000Z' }
		render(<MessageMapBubble {...props({ message })} />)
		expect(screen.getByText(`${time} · workspace.messages.positionCapturedAt`)).not.toBeNull()
	})

	it('counts the other messages', () => {
		render(<MessageMapBubble {...props({ othersCount: 2 })} />)
		expect(screen.getByText(/workspace\.messages\.othersCount/)).not.toBeNull()
	})

	it('tags an urgent message', () => {
		const message = { ...props().message, urgent: true }
		render(<MessageMapBubble {...props({ message })} />)
		expect(screen.getByText('workspace.messages.urgent')).not.toBeNull()
	})

	it('holds on hover, shows the croix and « Répondre », and releases on leave', () => {
		const onHold = vi.fn()
		const onRelease = vi.fn()
		render(<MessageMapBubble {...props({ onHold, onRelease })} />)
		fireEvent.mouseEnter(bubble())
		expect(onHold).toHaveBeenCalledTimes(1)
		expect(screen.getByRole('button', { name: 'workspace.messages.close' })).not.toBeNull()
		expect(screen.getByText('workspace.messages.reply')).not.toBeNull()
		fireEvent.mouseLeave(bubble())
		expect(onRelease).toHaveBeenCalledTimes(1)
	})

	it('holds while the keyboard focus is inside, and opens, answers and closes from it', () => {
		const p = props({ onHold: vi.fn(), onRelease: vi.fn() })
		render(<MessageMapBubble {...p} />)
		const text = screen.getByRole('button', { name: p.message.text })
		act(() => text.focus())
		expect(p.onHold).toHaveBeenCalledTimes(1)
		const reply = screen.getByRole('button', { name: 'workspace.messages.reply' })
		act(() => reply.focus())
		expect(p.onRelease).not.toHaveBeenCalled()
		fireEvent.click(text)
		expect(p.onOpenThread).toHaveBeenCalled()
		fireEvent.click(reply)
		expect(p.onReply).toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: 'workspace.messages.close' }))
		expect(p.onClose).toHaveBeenCalled()
		act(() => screen.getByRole('button', { name: 'workspace.messages.reply' }).blur())
		expect(p.onRelease).toHaveBeenCalledTimes(1)
	})

	it('offers no « Répondre » to a viewer who cannot write in the fil', () => {
		render(<MessageMapBubble {...props({ onReply: undefined })} />)
		fireEvent.mouseEnter(bubble())
		expect(screen.queryByText('workspace.messages.reply')).toBeNull()
	})

	it('fills the bar smoothly, from where it was, and pauses it while held', () => {
		vi.stubGlobal('matchMedia', () => ({ matches: false }))
		const { rerender } = render(<MessageMapBubble {...props({ elapsedMs: 4000 })} />)
		expect(progress().style.animationTimingFunction).toBe('linear')
		expect(progress().style.animationDelay).toBe('-4000ms')
		expect(progress().style.animationPlayState).toBe('running')
		rerender(<MessageMapBubble {...props({ elapsedMs: 4000, held: true })} />)
		expect(progress().style.animationPlayState).toBe('paused')
	})

	it('moves the bar in steps when the system asks for reduced motion', () => {
		vi.stubGlobal('matchMedia', (query: string) => ({
			matches: query === '(prefers-reduced-motion: reduce)',
		}))
		render(<MessageMapBubble {...props()} />)
		expect(progress().style.animationTimingFunction).toBe('steps(10, end)')
	})
})
