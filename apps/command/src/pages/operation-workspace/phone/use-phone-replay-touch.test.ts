import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { WorkspaceLayout } from './phone-layout'
import { usePhoneReplayTouch } from './use-phone-replay-touch'

function setup(layout: WorkspaceLayout, isTimeTravel: boolean) {
	const touchMoyen = vi.fn()
	const hook = renderHook(
		(props: { layout: WorkspaceLayout; isTimeTravel: boolean }) =>
			usePhoneReplayTouch(props.layout, props.isTimeTravel, touchMoyen),
		{ initialProps: { layout, isTimeTravel } },
	)
	return { ...hook, touchMoyen }
}

describe('usePhoneReplayTouch', () => {
	it('in the Rejeu on a phone, shows the Moyen touched instead of opening its sheet', () => {
		const { result, touchMoyen } = setup('phone', true)

		act(() => result.current.onTouch('a'))
		expect(result.current.touchedAssetId).toBe('a')
		expect(touchMoyen).not.toHaveBeenCalled()

		act(() => result.current.onTouch('b'))
		expect(result.current.touchedAssetId).toBe('b')
		act(() => result.current.onTouch('b')) // the same Moyen again closes it
		expect(result.current.touchedAssetId).toBeNull()
	})

	it('keeps the workspace touch on the desktop and outside the Rejeu', () => {
		for (const [layout, isTimeTravel] of [
			['desktop', true],
			['phone', false],
		] as const) {
			const { result, touchMoyen } = setup(layout, isTimeTravel)
			act(() => result.current.onTouch('a'))
			expect(touchMoyen).toHaveBeenCalledWith('a')
			expect(result.current.touchedAssetId).toBeNull()
		}
	})

	it('forgets the Moyen on leaving the Rejeu', () => {
		const { result, rerender } = setup('phone', true)
		act(() => result.current.onTouch('a'))

		rerender({ layout: 'phone', isTimeTravel: false })
		rerender({ layout: 'phone', isTimeTravel: true })
		expect(result.current.touchedAssetId).toBeNull()
	})
})
