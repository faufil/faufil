import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { I18nextProvider } from 'react-i18next'
import { NativeModules } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { createI18nInstance } from '@faufil/i18n'
import type { LocationReading } from '../lib/location/types'
import { PhoneMeasuresCard } from './PhoneMeasuresCard'

// The « Mesures de diagnostic » card, against a fake native queue and server answer.
const mockMeasure = { value: true as boolean | Error }
jest.mock('../lib/trpc', () => ({
	useTRPCClient: () => ({
		phoneMeasure: {
			config: {
				query: async () => {
					if (mockMeasure.value instanceof Error) throw mockMeasure.value
					return { measure: mockMeasure.value }
				},
			},
		},
	}),
}))

jest.mock('../hooks/useAppStateActive', () => ({ useAppStateActive: () => true }))

const nativeModules = NativeModules as Record<string, unknown>

function fakeQueue(rows: Record<string, unknown>[]) {
	nativeModules.NavisPhoneMeasures = {
		read: jest.fn(async (limit: number) =>
			rows.slice(0, limit).map((row, seq) => ({ seq, json: JSON.stringify({ seq, ...row }) })),
		),
	}
}

const reading = { accuracy: 7.6, capturedAt: new Date() } as unknown as LocationReading

async function render(lang: 'fr' | 'en' = 'fr', props = { lastReading: reading }) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={createI18nInstance(lang)}>
				<QueryClientProvider client={queryClient}>
					<PhoneMeasuresCard {...props} lastReportedAt={new Date(Date.now() - 12_000)} />
				</QueryClientProvider>
			</I18nextProvider>,
		)
	})
	// The server answer, then the first status read.
	for (let i = 0; i < 5; i++) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0))
		})
	}
	mounted.push(renderer)
	return renderer
}

const mounted: TestRenderer.ReactTestRenderer[] = []

function text(renderer: TestRenderer.ReactTestRenderer, testID: string): string {
	const node = renderer.root.findAll((n) => n.props.testID === testID && typeof n.type === 'string')
	return String(node[0]?.props.children)
}

beforeEach(() => {
	clearMockAsyncStorage()
	mockMeasure.value = true
})
afterEach(async () => {
	for (const renderer of mounted.splice(0)) await act(async () => renderer.unmount())
	nativeModules.NavisPhoneMeasures = undefined
})

describe('PhoneMeasuresCard', () => {
	it('shows what the phone measures now, on Android with the signal', async () => {
		fakeQueue([
			{
				capturedAt: Date.now() - 5_000,
				transport: 'cellular',
				networkType: 13,
				signal: 3,
				batteryLevel: 83,
				powerSaver: false,
				soloOutingActive: true,
			},
		])
		const renderer = await render()
		expect(text(renderer, 'phone-measures-network')).toBe('4G, signal 3 sur 4')
		expect(text(renderer, 'phone-measures-battery')).toBe('83 %')
		expect(text(renderer, 'phone-measures-accuracy')).toBe('8 m')
		expect(text(renderer, 'phone-measures-lastPosition')).toBe('Il y a 12 s')
		expect(text(renderer, 'phone-measures-powerSaver')).toBe('Désactivé')
		expect(text(renderer, 'phone-measures-soloOuting')).toBe('En cours')
		expect(text(renderer, 'phone-measures-pending')).toBe('1 mesure')
		expect(text(renderer, 'phone-measures-last-sent')).toBe('Jamais')
	})

	it('shows the network without a signal on iPhone', async () => {
		fakeQueue([
			{
				capturedAt: Date.now() - 5_000,
				transport: 'cellular',
				networkType: 'CTRadioAccessTechnologyLTE',
				powerSaver: true,
				soloOutingActive: false,
			},
		])
		const renderer = await render('en')
		expect(text(renderer, 'phone-measures-network')).toBe('4G')
		expect(text(renderer, 'phone-measures-powerSaver')).toBe('On')
		expect(text(renderer, 'phone-measures-soloOuting')).toBe('None')
		expect(text(renderer, 'phone-measures-pending')).toBe('1 measure')
	})

	it('writes Wi-Fi without the mobile signal', async () => {
		fakeQueue([
			{ capturedAt: Date.now() - 60_000 },
			{ capturedAt: Date.now(), transport: 'wifi', signal: 2 },
		])
		const renderer = await render()
		expect(text(renderer, 'phone-measures-network')).toBe('Wi-Fi')
		expect(text(renderer, 'phone-measures-pending')).toBe('2 mesures')
	})

	it('is hidden when the server does not ask for the measures', async () => {
		mockMeasure.value = false
		fakeQueue([])
		const renderer = await render()
		expect(renderer.root.findAll((n) => n.props.testID === 'phone-measures-card')).toHaveLength(0)
	})

	it('is hidden on a build without the native module', async () => {
		const renderer = await render()
		expect(renderer.root.findAll((n) => n.props.testID === 'phone-measures-card')).toHaveLength(0)
	})

	it('follows the last answer kept on the phone when offline', async () => {
		mockMeasure.value = true
		fakeQueue([])
		await render()
		mockMeasure.value = new TypeError('Network request failed')
		const renderer = await render()
		expect(renderer.root.findAll((n) => n.props.testID === 'phone-measures-card')).not.toHaveLength(
			0,
		)
		expect(text(renderer, 'phone-measures-network')).toBe('Inconnu')
	})
})
