import { createI18nInstance } from '@faufil/i18n'
import { createElement, useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { AccountAndDataSheet } from './AccountAndDataSheet'

jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ profile: { id: 'production', requestOrigin: 'https://faufil.app' } }),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

// A real usage always has some parent flipping `visible` back to `false` in
// response to `onClose` (ProfileScreen does exactly this with `accountDataOpen`); a bare
// `jest.fn()` for `onClose` can't reproduce the close animation the fix waits out, so this
// harness owns that one bit of state itself, same shape as the real call site. The defer
// mechanic itself (nothing fires before dismissal) is unit-tested directly against
// useDeferredSheetOpen.test.tsx — this only asserts the right button wires to the right opener.
async function renderAndPress(label: string) {
	const onOpenWipeLocalData = jest.fn()
	const onOpenDeleteAccount = jest.fn()
	function Harness() {
		const [visible, setVisible] = useState(true)
		return createElement(AccountAndDataSheet, {
			visible,
			onClose: () => setVisible(false),
			onOpenWipeLocalData,
			onOpenDeleteAccount,
		})
	}

	jest.useFakeTimers()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(createElement(I18nextProvider, { i18n }, createElement(Harness)))
	})
	await act(async () => {
		renderer.root.findByProps({ accessibilityLabel: label }).props.onPress()
	})
	act(() => {
		jest.advanceTimersByTime(500)
	})
	await act(async () => renderer.unmount())
	jest.useRealTimers()
	return { onOpenWipeLocalData, onOpenDeleteAccount }
}

// The single "Compte et données" entry point regrouping the two danger
// zones ProfileScreen used to show back to back — this sheet only owns the doorway,
// each destructive action keeps its own sheet/confirmation (WipeLocalDataSheet,
// DeleteAccountSheet, both unchanged).
describe('AccountAndDataSheet', () => {
	it('opens the wipe-local-data sheet, and only that one, once dismissed', async () => {
		const { onOpenWipeLocalData, onOpenDeleteAccount } = await renderAndPress(
			'Effacer les données locales',
		)
		expect(onOpenWipeLocalData).toHaveBeenCalledTimes(1)
		expect(onOpenDeleteAccount).not.toHaveBeenCalled()
	})

	it('opens the delete-account sheet, and only that one, once dismissed', async () => {
		const { onOpenWipeLocalData, onOpenDeleteAccount } =
			await renderAndPress('Supprimer mon compte')
		expect(onOpenDeleteAccount).toHaveBeenCalledTimes(1)
		expect(onOpenWipeLocalData).not.toHaveBeenCalled()
	})
})
