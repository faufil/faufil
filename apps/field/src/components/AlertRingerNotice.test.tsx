import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Platform, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockCritical = jest.fn()
const mockNotifications = jest.fn()
const mockRequestCritical = jest.fn(() => Promise.resolve())
jest.mock('../lib/notifications', () => ({
	getCriticalAlertState: () => mockCritical(),
	getNotificationPermissionStatus: () => mockNotifications(),
	requestCriticalAlertPermission: () => mockRequestCritical(),
	requestNotificationPermission: jest.fn(() => Promise.resolve()),
}))

import { useAlertRinger } from '../hooks/useAlertRinger'
import { RingerMutedCard, RingerRingsLine } from './AlertRingerNotice'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function Notice() {
	const ringer = useAlertRinger()
	return (
		<>
			<RingerMutedCard ringer={ringer} />
			<RingerRingsLine ringer={ringer} />
		</>
	)
}

async function render(critical: unknown, notifications: unknown = 'granted') {
	mockCritical.mockReturnValue(critical instanceof Promise ? critical : Promise.resolve(critical))
	mockNotifications.mockReturnValue(
		notifications instanceof Promise ? notifications : Promise.resolve(notifications),
	)
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<Notice />
			</I18nextProvider>,
		)
	})
	const text = renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
		.join(' | ')
	const allow = renderer.root.findAll(
		(node) => typeof node.type === 'string' && node.props.testID === 'alerts-ringer-allow',
	)
	return { renderer, text, allow }
}

const originalOS = Platform.OS
afterEach(() => {
	Platform.OS = originalOS
	jest.clearAllMocks()
})

describe('The Alertes tab and the ringing', () => {
	it('granted, notifications allowed: says the phone rings even on silent', async () => {
		const { text, allow } = await render('granted')
		expect(text).toBe('Ce téléphone sonne même en silencieux.')
		expect(allow).toHaveLength(0)
	})

	it('denied on Android: the amber card, its Do Not Disturb line and « Autoriser la sonnerie »', async () => {
		Platform.OS = 'android'
		const { text, allow } = await render('denied')
		expect(text).toContain('Une alerte peut rester muette')
		expect(text).toContain('Quand « Ne pas déranger » est actif.')
		expect(text).not.toContain('sonne même')
		expect(allow).toHaveLength(1)
	})

	it('not determined on iPhone: the amber card, its silent-mode line, and the iOS prompt', async () => {
		Platform.OS = 'ios'
		const { text, allow } = await render('not-determined')
		expect(text).toContain('Une alerte peut rester muette')
		expect(text).toContain('Quand le téléphone est en silencieux.')
		expect(allow).toHaveLength(1)
		await act(async () => allow[0]?.props.onClick())
		expect(mockRequestCritical).toHaveBeenCalled()
	})

	it('unsupported (iPhone today): the amber card without a button', async () => {
		Platform.OS = 'ios'
		const { text, allow } = await render('unsupported')
		expect(text).toContain('Une alerte peut rester muette')
		expect(allow).toHaveLength(0)
	})

	it('unknown state: says nothing', async () => {
		const pending = new Promise(() => {})
		const { renderer } = await render(pending)
		expect(renderer.toJSON()).toBeNull()
		const { renderer: unavailable } = await render('unavailable')
		expect(unavailable.toJSON()).toBeNull()
	})

	it('granted but notifications refused: never says the phone rings', async () => {
		const { text, allow } = await render('granted', 'denied')
		expect(text).toContain('Une alerte peut rester muette')
		expect(text).not.toContain('sonne même')
		expect(allow).toHaveLength(1)
	})
})
