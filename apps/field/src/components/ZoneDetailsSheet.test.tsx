import type { ZoneStatus } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { ZoneDetailsSheet } from './ZoneDetailsSheet'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

const ZONE = {
	id: 'zone-1',
	name: 'Zone interdite',
	type: 'interdite' as 'interdite' | 'information',
	status: 'actif' as ZoneStatus,
}
const ZONE_TYPE = { name: 'Zone rouge', strokeColor: '#dc2626' }

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) {
		await act(() => {
			activeRenderer?.unmount()
		})
	}
	activeRenderer = null
})

async function renderSheet(props: {
	zone: typeof ZONE | null
	zoneType: typeof ZONE_TYPE | null
	onClose?: () => void
}) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(ZoneDetailsSheet, {
					visible: true,
					zone: props.zone,
					zoneType: props.zoneType,
					onClose: props.onClose ?? jest.fn(),
				}),
			),
		)
	})
	activeRenderer = renderer
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findAllByType(Text).map((t) => t.props.children)
}

describe('ZoneDetailsSheet', () => {
	it('renders nothing when no zone is given', async () => {
		const renderer = await renderSheet({ zone: null, zoneType: null })

		expect(renderer.toJSON()).toBeNull()
	})

	it("shows the zone's name, its kind, then its Zone Type (planche 23)", async () => {
		const renderer = await renderSheet({
			zone: { ...ZONE, name: 'Berges inondées' },
			zoneType: ZONE_TYPE,
		})

		expect(texts(renderer)).toEqual(['Berges inondées', 'Zone interdite', 'Zone rouge'])
	})

	it('says « Zone d’information » for an information Zone', async () => {
		const renderer = await renderSheet({ zone: { ...ZONE, type: 'information' }, zoneType: null })

		expect(texts(renderer)).toContain('Zone d’information')
	})

	it('calls onClose from the close button', async () => {
		const onClose = jest.fn()
		const renderer = await renderSheet({ zone: ZONE, zoneType: ZONE_TYPE, onClose })

		await act(() => {
			renderer.root
				.findAllByType(TouchableOpacity)
				.find((el) => el.props.accessibilityLabel === 'Fermer')
				?.props.onPress()
		})

		expect(onClose).toHaveBeenCalledTimes(1)
	})
})
