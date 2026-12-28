import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Keyboard, TextInput } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { CreatePoiSheet } from './CreatePoiSheet'
import { MapSheet } from './MapSheet'

// « Modifier le POI » closes the keyboard before any change that unmounts its
// field: once the field is gone, Android can leave the keyboard open over the map.

const mockUpdatePoiFn = jest.fn(() => Promise.resolve({}))

jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		poi: {
			list: { queryKey: (input: unknown) => ['pois', input] },
			update: { mutationOptions: (opts: object) => ({ mutationFn: mockUpdatePoiFn, ...opts }) },
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const NOW = new Date().toISOString()
const POI_TYPES = ['Poste de secours', 'Zone dangereuse'].map((name, index) => ({
	id: `type-${index}`,
	operationId: 'op-1',
	name,
	icon: 'Cross' as const,
	color: '#dc2626',
	dangerous: false,
	position: index,
	createdAt: NOW,
	updatedAt: NOW,
}))

const POI = {
	id: 'poi-1',
	operationId: 'op-1',
	name: 'Nouveau POI',
	poiTypeId: 'type-0',
	lat: 45.75,
	lon: 4.85,
	address: null,
	dangerous: false,
	createdByUserId: 'user-1',
	temporary: false,
	importBatchId: null,
	archivedAt: null,
	createdAt: NOW,
	updatedAt: NOW,
}

let renderer: TestRenderer.ReactTestRenderer
let fieldMountedAtDismiss: boolean[]
// Whether the keyboard was already closed when the sheet asked to be closed.
let dismissedBeforeClose: boolean[]
const onClose = jest.fn(() => {
	dismissedBeforeClose.push(fieldMountedAtDismiss.length > 0)
})

function textFieldCount() {
	return renderer.root.findAllByType(TextInput).length
}

beforeEach(async () => {
	fieldMountedAtDismiss = []
	dismissedBeforeClose = []
	jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {
		fieldMountedAtDismiss.push(textFieldCount() > 0)
	})
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } },
	})
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(
					QueryClientProvider,
					{ client: queryClient },
					createElement(CreatePoiSheet, {
						poi: POI,
						operationId: 'op-1',
						poiTypes: POI_TYPES,
						onClose,
					}),
				),
			),
		)
	})
	expect(textFieldCount()).toBeGreaterThan(0)
})

afterEach(async () => {
	await act(() => renderer.unmount())
	jest.restoreAllMocks()
	onClose.mockClear()
	mockUpdatePoiFn.mockClear()
})

async function press(props: Record<string, unknown>) {
	await act(async () => {
		renderer.root.findByProps(props).props.onPress()
		await Promise.resolve()
	})
}

const changeType = { accessibilityLabel: 'Changer de type', accessibilityRole: 'button' }

function expectDismissedWhileFieldMounted() {
	expect(fieldMountedAtDismiss.length).toBeGreaterThan(0)
	expect(fieldMountedAtDismiss.every(Boolean)).toBe(true)
}

function expectDismissedThenClosed() {
	expectDismissedWhileFieldMounted()
	expect(dismissedBeforeClose).toEqual([true])
}

describe('CreatePoiSheet closes the keyboard', () => {
	it('after a successful save', async () => {
		await press({ testID: 'poi-form-submit', accessibilityRole: 'button' })

		expect(mockUpdatePoiFn).toHaveBeenCalledTimes(1)
		expectDismissedThenClosed()
	})

	it('on « Annuler »', async () => {
		await press({ testID: 'poi-form-cancel', accessibilityRole: 'button' })

		expectDismissedThenClosed()
	})

	// A drag down and Android's Back both end in the sheet's `onClose` (MapSheet.test.tsx).
	it('when the sheet is closed', async () => {
		await act(async () => renderer.root.findByType(MapSheet).props.onClose())

		expectDismissedThenClosed()
	})

	it('on « Changer de type »', async () => {
		await press(changeType)

		expectDismissedWhileFieldMounted()
		expect(onClose).not.toHaveBeenCalled()
	})

	it('when a type is picked, and when going back to the form', async () => {
		await press(changeType)
		fieldMountedAtDismiss = []
		await press({ accessibilityLabel: 'Zone dangereuse', accessibilityRole: 'button' })
		expectDismissedWhileFieldMounted()

		await press(changeType)
		fieldMountedAtDismiss = []
		await press({ testID: 'add-poi-back', accessibilityRole: 'button' })
		expectDismissedWhileFieldMounted()
	})
})
