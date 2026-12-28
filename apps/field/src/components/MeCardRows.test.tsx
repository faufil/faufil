import { createI18nInstance } from '@faufil/i18n'
import { type ComponentProps, createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { SoloOutingApi } from '../hooks/useSoloOuting'
import { quietSoloApi } from '../test-utils/solo-outing-api'
import { MeCardRows, POSITION_WARNING_DELAY_MS } from './MeCardRows'
import { Text } from './Text'

// Maquette 11: « Position périmée » and « Partir en solo » in the Moi card.
// The detail sheet is Plus's, tested there; here only whether it opens.
jest.mock('./TransmissionDetailSheet', () => ({
	TransmissionDetailSheet: (props: { visible: boolean }) =>
		props.visible
			? require('react').createElement('View', { testID: 'transmission-detail' })
			: null,
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

type Props = ComponentProps<typeof MeCardRows>

function soloApi(overrides: Partial<SoloOutingApi> = {}): SoloOutingApi {
	return {
		...quietSoloApi(),
		enabled: true,
		defaults: { checkInIntervalMinutes: 60, graceMinutes: 5 },
		outing: null,
		nextReminderAt: null,
		nextReminderKind: null,
		alarmAt: null,
		overdue: false,
		start: jest.fn(async () => true),
		checkIn: jest.fn(async () => undefined),
		announceNoNetwork: jest.fn(async () => true),
		end: jest.fn(async () => undefined),
		...overrides,
	}
}

const lastSent = new Date(2026, 11, 27, 20, 41)
const sending = {
	permission: 'granted' as const,
	lastReading: null,
	lastReportedAt: lastSent,
	hasSentSinceLaunch: true,
	isSending: false,
	sendNow: jest.fn(),
}
const stalled: Partial<Props> = { liaisonStatus: 'lost' }

function props(overrides: Partial<Props> = {}): Props {
	return {
		operationId: 'op-1',
		tracking: sending,
		liaisonStatus: 'established',
		isPaused: false,
		operationClosed: false,
		outbox: {} as FieldOutboxApi,
		solo: soloApi(),
		onStartSolo: jest.fn(),
		...overrides,
	}
}

let renderer: TestRenderer.ReactTestRenderer
async function render(overrides: Partial<Props> = {}) {
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(MeCardRows, props(overrides))),
		)
	})
}
async function update(overrides: Partial<Props>) {
	await act(async () => {
		renderer.update(
			createElement(I18nextProvider, { i18n }, createElement(MeCardRows, props(overrides))),
		)
	})
}
async function wait(ms: number) {
	await act(async () => {
		jest.advanceTimersByTime(ms)
	})
}
// Host nodes only: a testID is passed down through each composite layer.
const byId = (testID: string) =>
	renderer.root.findAll((node) => node.props.testID === testID && typeof node.type === 'string')
const press = (testID: string) =>
	act(async () => {
		renderer.root
			.findAll(
				(node) => node.props.testID === testID && typeof node.props.onPress === 'function',
			)[0]
			?.props.onPress()
	})
const texts = () =>
	renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.join('|')

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
	act(() => renderer.unmount())
	jest.useRealTimers()
})

describe('MeCardRows, position that no longer leaves', () => {
	it('shows « Position périmée » and the last send once the state has lasted a minute', async () => {
		await render(stalled)
		expect(byId('me-position-warning')).toHaveLength(0)

		await wait(POSITION_WARNING_DELAY_MS - 1000)
		expect(byId('me-position-warning')).toHaveLength(0)

		await wait(1000)
		expect(texts()).toContain('Position périmée|Dernier envoi à 20:41')
	})

	it('shows « En attente d’envoi », without a time when no send is known', async () => {
		await render({
			tracking: { ...sending, lastReportedAt: null, hasSentSinceLaunch: false },
		})
		await wait(POSITION_WARNING_DELAY_MS)
		expect(texts()).toContain('En attente d’envoi')
		expect(texts()).not.toContain('Dernier envoi')
	})

	it('goes as soon as the Liaison is back, and waits a full minute again after that', async () => {
		await render(stalled)
		await wait(POSITION_WARNING_DELAY_MS)
		expect(byId('me-position-warning')).toHaveLength(1)

		await update({ liaisonStatus: 'established' })
		expect(byId('me-position-warning')).toHaveLength(0)

		await update(stalled)
		await wait(POSITION_WARNING_DELAY_MS - 1000)
		expect(byId('me-position-warning')).toHaveLength(0)
	})

	it.each<[string, Partial<Props>]>([
		['while the position leaves', {}],
		['during a Pause', { ...stalled, isPaused: true }],
		['once the Operation is closed', { ...stalled, operationClosed: true }],
		['when location is refused', { ...stalled, tracking: { ...sending, permission: 'denied' } }],
	])('shows nothing %s', async (_, overrides) => {
		await render(overrides)
		await wait(POSITION_WARNING_DELAY_MS * 2)
		expect(byId('me-position-warning')).toHaveLength(0)
	})

	it('opens the transmission detail sheet', async () => {
		await render(stalled)
		await wait(POSITION_WARNING_DELAY_MS)
		expect(byId('transmission-detail')).toHaveLength(0)
		await press('me-position-warning')
		expect(byId('transmission-detail')).toHaveLength(1)
	})
})

describe('MeCardRows, « Partir en solo »', () => {
	it('opens the same start sheet as the map', async () => {
		const onStartSolo = jest.fn()
		await render({ onStartSolo })
		expect(texts()).toContain('Partir en solo')
		await press('me-solo-start')
		expect(onStartSolo).toHaveBeenCalledTimes(1)
	})

	it.each<[string, Partial<SoloOutingApi>]>([
		['when the Operation does not allow it', { enabled: false }],
		[
			'while a Sortie runs',
			{
				outing: {
					id: 'outing',
					plannedEndAt: new Date(),
					checkInIntervalMinutes: 60,
					graceMinutes: 5,
					nextCheckInDueAt: new Date(),
					noNetworkUntil: null,
					lastCheckInAt: null,
				},
			},
		],
		['while a Sortie waits to end', { endQueued: true }],
	])('is absent %s', async (_, solo) => {
		await render({ solo: soloApi(solo) })
		expect(byId('me-solo-start')).toHaveLength(0)
	})
})
