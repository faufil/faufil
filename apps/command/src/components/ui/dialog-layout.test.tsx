import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

let compact = false
vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => compact }))
const { useDialogContentClassName, useDialogFooterClassName } = await import('./dialog-layout')

describe('Dialog layout', () => {
	it('keeps the centred box and the caller classes from 768 px up', () => {
		compact = false
		const { result } = renderHook(() => useDialogContentClassName('sm:max-w-lg max-h-[85vh]'))
		expect(result.current).toContain('top-1/2')
		expect(result.current).toContain('sm:max-w-lg')
		expect(result.current).toContain('max-h-[85vh]')
	})

	it('takes the whole screen on a phone, whatever the caller asked', () => {
		compact = true
		const { result } = renderHook(() => useDialogContentClassName('sm:max-w-lg max-h-[85vh]'))
		const classes = result.current.split(' ')
		expect(classes).toEqual(expect.arrayContaining(['top-0', 'left-0', 'h-dvh', 'w-full']))
		expect(classes).not.toContain('sm:max-w-lg')
		expect(classes).not.toContain('max-h-[85vh]')
		expect(classes).not.toContain('top-1/2')
	})

	it('pins the footer at the bottom on a phone', () => {
		compact = true
		const { result } = renderHook(() => useDialogFooterClassName(undefined))
		expect(result.current.split(' ')).toEqual(expect.arrayContaining(['sticky', 'bottom-0']))
	})
})
