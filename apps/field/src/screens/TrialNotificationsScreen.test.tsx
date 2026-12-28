import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { Linking, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { Text } from '../components/Text'
import type { PermissionDisclosureFlow } from '../hooks/usePermissionDisclosureFlow'
import type { TrialProtections } from '../hooks/useTrialProtections'
import { blockingScreen } from './MainTabs.gates'

// Android, a trial Operation: entering waits for notifications.
let mockStatus: 'granted' | 'denied' | 'not-determined' = 'denied'
const mockRequest = jest.fn(async () => {})
jest.mock('../lib/notifications', () => ({
	requestNotificationPermission: () => mockRequest(),
	getNotificationPermissionStatus: async () => mockStatus,
}))

const i18n = createI18nInstance('fr')
let renderer: TestRenderer.ReactTestRenderer | null = null

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

afterEach(async () => {
	await act(() => renderer?.unmount())
	renderer = null
	jest.restoreAllMocks()
	mockRequest.mockClear()
})

const noDisclosure: PermissionDisclosureFlow = {
	activeDisclosure: null,
	locationAcknowledged: true,
	notificationsGranted: false,
	acknowledgeLocation: jest.fn(),
	acknowledgeNotifications: jest.fn(),
	deferNotifications: jest.fn(),
}

function trial(patch: Partial<TrialProtections> = {}): TrialProtections {
	return {
		notificationsRequired: true,
		notificationsOff: false,
		holdTracking: true,
		recheckNotifications: jest.fn(),
		...patch,
	}
}

async function render(element: ReturnType<typeof blockingScreen>) {
	await act(() => {
		renderer = TestRenderer.create(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
	})
	if (!renderer) throw new Error('not rendered')
	return renderer
}

function press(r: TestRenderer.ReactTestRenderer, label: string) {
	const button = r.root
		.findAllByType(TouchableOpacity)
		.find((el) => el.findAll((node) => node.props?.children === label).length > 0)
	if (!button) throw new Error(`no button « ${label} »`)
	return act(async () => {
		button.props.onPress()
		for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

describe('écran « Autorisez les notifications » à l’essai', () => {
	it('s’affiche tant que les notifications manquent', async () => {
		const r = await render(
			blockingScreen({ disclosureFlow: noDisclosure, trial: trial(), onChooseAnother: jest.fn() }),
		)
		const texts = r.root.findAllByType(Text).map((node) => node.props.children)
		expect(texts).toContain('Autorisez les notifications')
	})

	it('refusées : demande au système, puis ouvre les réglages et relit au retour', async () => {
		mockStatus = 'denied'
		const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
		openSettings.mockClear() // the preset's Linking is already a mock: spyOn keeps its calls
		const protections = trial()
		const r = await render(
			blockingScreen({
				disclosureFlow: noDisclosure,
				trial: protections,
				onChooseAnother: jest.fn(),
			}),
		)

		await press(r, 'Autoriser les notifications')

		expect(mockRequest).toHaveBeenCalled()
		expect(openSettings).toHaveBeenCalled()
		expect(protections.recheckNotifications).toHaveBeenCalled()
	})

	it('accordées dans la fenêtre du système : pas de détour par les réglages', async () => {
		mockStatus = 'granted'
		const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
		openSettings.mockClear() // the preset's Linking is already a mock: spyOn keeps its calls
		const protections = trial()
		const r = await render(
			blockingScreen({
				disclosureFlow: noDisclosure,
				trial: protections,
				onChooseAnother: jest.fn(),
			}),
		)

		await press(r, 'Autoriser les notifications')

		expect(openSettings).not.toHaveBeenCalled()
		expect(protections.recheckNotifications).toHaveBeenCalled()
	})

	it('« Choisir une autre Opération » ramène à la liste', async () => {
		const onChooseAnother = jest.fn()
		const r = await render(
			blockingScreen({ disclosureFlow: noDisclosure, trial: trial(), onChooseAnother }),
		)
		await press(r, 'Choisir une autre Opération')
		expect(onChooseAnother).toHaveBeenCalled()
	})

	it('vient après les écrans d’explication, et disparaît quand rien ne manque', () => {
		const location = { ...noDisclosure, activeDisclosure: 'location' as const }
		const shown = blockingScreen({
			disclosureFlow: location,
			trial: trial(),
			onChooseAnother: jest.fn(),
		})
		expect(shown?.props).toHaveProperty('onAcknowledge', location.acknowledgeLocation)

		const none = blockingScreen({
			disclosureFlow: noDisclosure,
			trial: trial({ notificationsRequired: false }),
			onChooseAnother: jest.fn(),
		})
		expect(none).toBeNull()
	})
})
