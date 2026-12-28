import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Vibration } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { type SosDelivery, useSosHold } from '../hooks/useSosHold'
import { SosButton } from './SosButton'
import { SosOverlay } from './SosOverlay'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
	jest.useRealTimers()
	jest.restoreAllMocks()
})

// The button and the overlay, wired as MainTabs wires them.
function Harness({ raise, shown }: { raise: () => Promise<SosDelivery>; shown: boolean }) {
	const hold = useSosHold(raise)
	return (
		<>
			{shown && (
				<SosButton onPressIn={hold.press} onPressOut={hold.release} onMeasure={hold.measure} />
			)}
			<SosOverlay phase={hold.phase} buttonFrame={hold.buttonFrame} />
		</>
	)
}

async function render(delivery: SosDelivery = 'sent') {
	const raise = jest.fn(async () => delivery)
	const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {})
	const tree = (shown: boolean) => (
		<I18nextProvider i18n={i18n}>
			<Harness raise={raise} shown={shown} />
		</I18nextProvider>
	)
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(tree(true))
	})
	const button = () => renderer.root.findByType(SosButton).findByProps({ testID: 'sos-button' })
	const fire = (name: 'onPressIn' | 'onPressOut') =>
		act(async () => {
			button().props[name]()
		})
	const wait = (ms: number) =>
		act(async () => {
			jest.advanceTimersByTime(ms)
		})
	const texts = () => JSON.stringify(renderer.toJSON())
	const hideButton = () =>
		act(async () => {
			renderer.update(tree(false))
		})
	return { raise, vibrate, button, fire, wait, texts, hideButton }
}

describe('SOS hold', () => {
	it('is a labelled button with no plain press', async () => {
		const { button } = await render()
		expect(button().props.accessibilityRole).toBe('button')
		expect(button().props.accessibilityLabel).toBe('Envoyer un SOS')
		expect(button().props.onPress).toBeUndefined()
	})

	it('veils the screen and counts down while held', async () => {
		const { fire, wait, texts } = await render()
		await fire('onPressIn')
		expect(texts()).toContain('encore 3 s pour envoyer le SOS')
		await wait(1000)
		expect(texts()).toContain('encore 2 s pour envoyer le SOS')
		expect(texts()).toContain('Relâchez pour annuler')
	})

	it('sends nothing on an early release, says so, then clears itself', async () => {
		const { raise, vibrate, fire, wait, texts } = await render()
		await fire('onPressIn')
		await wait(2999)
		await fire('onPressOut')
		expect(texts()).toContain('SOS non envoyé')
		await wait(2000)
		expect(texts()).not.toContain('SOS non envoyé')
		expect(raise).not.toHaveBeenCalled()
		expect(vibrate).not.toHaveBeenCalled()
	})

	it('sends and vibrates once after 3 s, and the release that follows changes nothing', async () => {
		const { raise, vibrate, fire, wait, texts } = await render()
		await fire('onPressIn')
		await wait(3000)
		await fire('onPressOut')
		expect(raise).toHaveBeenCalledTimes(1)
		expect(vibrate).toHaveBeenCalledTimes(1)
		expect(texts()).toContain('SOS envoyé')
		await wait(3000)
		expect(texts()).not.toContain('SOS envoyé')
	})

	it('never says « envoyé » while the SOS waits for the network', async () => {
		const { fire, wait, texts } = await render('queued')
		await fire('onPressIn')
		await wait(3000)
		expect(texts()).toContain('SOS en attente de réseau')
		expect(texts()).not.toContain('SOS envoyé')
	})

	it('claims neither « envoyé » nor « no network » while the request is in flight', async () => {
		const { fire, wait, texts, raise } = await render()
		raise.mockImplementation(() => new Promise(() => {}))
		await fire('onPressIn')
		await wait(3000)
		expect(texts()).toContain('Envoi du SOS')
		expect(texts()).not.toContain('SOS en attente de réseau')
		await wait(10_000)
		expect(texts()).not.toContain('Envoi du SOS')
	})

	it('sends nothing when the button goes away mid-hold', async () => {
		const { raise, fire, wait, hideButton } = await render()
		await fire('onPressIn')
		await hideButton()
		await wait(5000)
		expect(raise).not.toHaveBeenCalled()
	})
})
