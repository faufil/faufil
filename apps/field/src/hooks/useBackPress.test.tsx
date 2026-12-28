import { NavigationContext } from '@react-navigation/native'
import TestRenderer, { act } from 'react-test-renderer'

import { installFakeBackHandler } from '../test-utils/fake-back-handler'
import { useBackPress } from './useBackPress'

// What a screen's own Back listener closes, and when it lets the press through.

function Probe({ active, onBack }: { active: boolean; onBack: () => void }) {
	useBackPress(active, onBack)
	return null
}

let renderer: TestRenderer.ReactTestRenderer | null = null
async function render(active: boolean, onBack: () => void, focused?: boolean) {
	const probe = <Probe active={active} onBack={onBack} />
	const navigation = { isFocused: () => focused } as never
	await act(async () => {
		renderer = TestRenderer.create(
			focused === undefined ? (
				probe
			) : (
				<NavigationContext.Provider value={navigation}>{probe}</NavigationContext.Provider>
			),
		)
	})
}

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
	jest.restoreAllMocks()
})

describe('useBackPress', () => {
	it('handles Back while active, and stops it there', async () => {
		const { pressBack } = installFakeBackHandler()
		const onBack = jest.fn()
		await render(true, onBack, true)

		expect(pressBack()).toBe(true)
		expect(onBack).toHaveBeenCalledTimes(1)
	})

	it('lets Back through while its screen is not on display (another tab)', async () => {
		const { pressBack } = installFakeBackHandler()
		const onBack = jest.fn()
		await render(true, onBack, false)

		expect(pressBack()).toBe(false)
		expect(onBack).not.toHaveBeenCalled()
	})

	it('does not listen while inactive, nor once unmounted', async () => {
		const { pressBack } = installFakeBackHandler()
		const onBack = jest.fn()
		await render(false, onBack)
		expect(pressBack()).toBe(false)

		await render(true, onBack)
		await act(async () => renderer?.unmount())
		renderer = null
		expect(pressBack()).toBe(false)
		expect(onBack).not.toHaveBeenCalled()
	})
})
