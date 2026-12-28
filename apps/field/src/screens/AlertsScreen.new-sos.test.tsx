import { act } from 'react-test-renderer'

import { makeAlert, mockState, press, render, shown, texts } from './AlertsScreen.test-harness'

// A detail left open must not hide a SOS that came in since.

const old = makeAlert({ id: 'old', cause: 'check_in_missed', userName: 'Julie' })
const sos = makeAlert({ id: 'sos', userName: 'Camille' })
const battery = makeAlert({ id: 'battery', cause: 'battery_low', userName: 'Léo' })

async function openOld() {
	const screen = await render({ alerts: [old] })
	await press(screen.renderer, 'alert-row-old')
	expect(shown(screen.renderer, 'alert-detail')).toBe(true)
	return screen
}

describe('AlertsScreen and a new SOS', () => {
	it('shows the list, SOS first, when the person comes back to the tab', async () => {
		const { renderer, rerender } = await openOld()

		await rerender([old], false)
		await rerender([old, sos], false)
		await rerender([old, sos], true)

		expect(shown(renderer, 'alert-detail')).toBe(false)
		expect(shown(renderer, 'alerts-screen')).toBe(true)
		const rows = renderer.root
			.findAll(
				(node) => typeof node.props.testID === 'string' && /^alert-row-/.test(node.props.testID),
			)
			.map((node) => node.props.testID)
		expect([...new Set(rows)]).toEqual(['alert-row-sos', 'alert-row-old'])
		await act(async () => renderer.unmount())
	})

	it('keeps the detail on screen with « SOS · Camille », which opens the SOS', async () => {
		const { renderer, rerender } = await openOld()

		await rerender([old, sos])

		expect(shown(renderer, 'alert-detail')).toBe(true)
		expect(texts(renderer)).toContain('SOS · Camille')
		expect(texts(renderer)).toContain('Julie')

		await press(renderer, 'alerts-new-sos')

		expect(shown(renderer, 'alerts-new-sos')).toBe(false)
		expect(texts(renderer)).toContain('Camille')
		expect(texts(renderer)).not.toContain('Julie')
		await act(async () => renderer.unmount())
	})

	it('lets a low battery move nothing', async () => {
		const { renderer, rerender } = await openOld()

		await rerender([old, battery])
		expect(shown(renderer, 'alerts-new-sos')).toBe(false)
		await rerender([old, battery], false)
		await rerender([old, battery], true)

		expect(shown(renderer, 'alert-detail')).toBe(true)
		expect(texts(renderer)).toContain('Julie')
		await act(async () => renderer.unmount())
	})

	it('opens the SOS whose notification is tapped over a detail left open', async () => {
		const { renderer, rerender } = await openOld()
		mockState.fromPush = sos

		await rerender([old, sos], false)
		await rerender([old, sos], true, { openLogEntryId: 'entry-sos' })
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})

		expect(shown(renderer, 'alert-detail')).toBe(true)
		expect(shown(renderer, 'alerts-new-sos')).toBe(false)
		expect(texts(renderer)).toContain('Camille')
		expect(texts(renderer)).not.toContain('Julie')
		await act(async () => renderer.unmount())
	})
})
