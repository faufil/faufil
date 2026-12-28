import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ColorScheme } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { ServerPickerModal } from './ServerPickerModal'

const localProfile = {
	id: 'local' as const,
	label: 'Local',
	apiUrl: 'http://localhost:3002',
	requestOrigin: 'http://localhost:5173',
}
const productionProfile = {
	id: 'production' as const,
	label: 'Production',
	apiUrl: 'https://api.faufil.app',
	requestOrigin: 'https://faufil.app',
}

// Only useServerProfile is faked; the real canUseServerSelection / OFFGRID_LABEL
// stay (requireActual) so the test exercises the component's real activation rule.
let mockContext: {
	profile: typeof localProfile | typeof productionProfile
	availableProfiles: (typeof localProfile | typeof productionProfile)[]
	offgridAddress: string
	localAddress: string
	setProfile: jest.Mock
}
jest.mock('../lib/server-profile', () => {
	const actual = jest.requireActual('../lib/server-profile')
	return { ...actual, useServerProfile: () => mockContext }
})

const i18n = createI18nInstance('fr')
const OFFGRID_A11Y = 'Adresse du boîtier local (IP ou IP:port)'
// Was "Hors-ligne" (see ServerPickerModal's own comment).
const OFFGRID_ROW_LABEL = 'Boîtier local'

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	mockContext = {
		profile: productionProfile,
		availableProfiles: [localProfile, productionProfile],
		offgridAddress: '',
		localAddress: '',
		setProfile: jest.fn(),
	}
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
})

// A shared mock (reset in beforeEach below) rather than one recreated fresh
// inside `tree()`: the discard-confirmation tests need to assert on the same
// instance `onClose` was (or wasn't) called on across a `renderer.update`.
let mockOnClose: jest.Mock
beforeEach(() => {
	mockOnClose = jest.fn()
})

function tree(visible: boolean) {
	return createElement(
		I18nextProvider,
		{ i18n },
		createElement(ServerPickerModal, { visible, onClose: mockOnClose }),
	)
}
async function render(visible = true, scheme?: ColorScheme) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(withScheme(scheme, tree(visible)))
	})
	activeRenderer = renderer
	return renderer
}
async function setVisible(renderer: TestRenderer.ReactTestRenderer, visible: boolean) {
	await act(async () => {
		renderer.update(tree(visible))
	})
}
function findRow(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((row) => row.findAll((n) => n.props?.children === label).length > 0)
}
// Same lookup, different name at the call site — a "row" reads oddly for the
// discard-confirmation's two action buttons below.
const findButton = findRow
function hasOffgridInput(renderer: TestRenderer.ReactTestRenderer) {
	// The custom TextInput forwards accessibilityLabel through a few nested nodes,
	// so presence — not an exact count — is what matters here.
	return renderer.root.findAllByProps({ accessibilityLabel: OFFGRID_A11Y }).length > 0
}
function hasText(renderer: TestRenderer.ReactTestRenderer, text: string) {
	return renderer.root.findAll((n) => n.props?.children === text).length > 0
}

describe('ServerPickerModal re-sync on reopen', () => {
	it('re-seeds from the actually-active profile each time it opens, discarding an unvalidated selection', async () => {
		const renderer = await render(true)
		// Active profile is Production — no off-grid field yet.
		expect(hasOffgridInput(renderer)).toBe(false)

		// Select Hors-ligne without validating: the off-grid field appears.
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		expect(hasOffgridInput(renderer)).toBe(true)

		// Close then reopen (the component is never unmounted between opens).
		await setVisible(renderer, false)
		await setVisible(renderer, true)

		// Back on the real active profile (Production) — the abandoned off-grid
		// selection left no trace, and the field is gone.
		expect(hasOffgridInput(renderer)).toBe(false)
	})
})

describe('ServerPickerModal off-grid without address', () => {
	it('shows the reason the button is inert, not just a dead button', async () => {
		const renderer = await render(true)
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		expect(hasText(renderer, i18n.t('auth.serverOffgridRequired'))).toBe(true)
	})

	it('hides the reason once an address is present', async () => {
		mockContext.profile = { ...productionProfile }
		mockContext.offgridAddress = '192.168.1.50'
		const renderer = await render(true)
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		expect(hasText(renderer, i18n.t('auth.serverOffgridRequired'))).toBe(false)
	})
})

describe('ServerPickerModal address field label', () => {
	it('shows a persistent visible label above the off-grid address field, not just a placeholder', async () => {
		const renderer = await render(true)
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		// The label text survives typing — unlike the placeholder, which the real
		// TextInput would clear as soon as `value` is non-empty.
		const [offgridInput] = renderer.root.findAllByProps({ accessibilityLabel: OFFGRID_A11Y })
		await act(async () => {
			offgridInput.props.onChangeText('192.168.1.50')
		})
		expect(hasText(renderer, i18n.t('auth.serverOffgridAddress'))).toBe(true)
	})

	it('renders the custom-address selection as the off-grid preset ("Boîtier local"), not "Hors-ligne"', async () => {
		const renderer = await render(true)
		expect(findRow(renderer, 'Hors-ligne')).toBeUndefined()
		expect(findRow(renderer, OFFGRID_ROW_LABEL)).not.toBeUndefined()
	})
})

describe('ServerPickerModal close confirmation preserves a typed address', () => {
	async function selectOffgridAndType(renderer: TestRenderer.ReactTestRenderer, address: string) {
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		const [offgridInput] = renderer.root.findAllByProps({ accessibilityLabel: OFFGRID_A11Y })
		await act(async () => {
			offgridInput.props.onChangeText(address)
		})
		return offgridInput
	}

	function pressScrim(renderer: TestRenderer.ReactTestRenderer) {
		return act(async () => {
			renderer.root.findByProps({ testID: 'bottom-sheet-scrim' }).props.onPress()
		})
	}

	it('does not close on a scrim tap (or the Android back button, same handler) while a typed address would be lost', async () => {
		const renderer = await render(true)
		await selectOffgridAndType(renderer, '192.168.1.50')

		await pressScrim(renderer)

		expect(mockOnClose).not.toHaveBeenCalled()
		expect(hasText(renderer, i18n.t('auth.serverPickerDiscardTitle'))).toBe(true)
	})

	it('keeps the typed address when the discard prompt is cancelled', async () => {
		const renderer = await render(true)
		await selectOffgridAndType(renderer, '192.168.1.50')
		await pressScrim(renderer)

		const cancelButton = findButton(renderer, i18n.t('auth.serverPickerDiscardCancel'))
		await act(async () => {
			cancelButton?.props.onPress()
		})

		expect(hasText(renderer, i18n.t('auth.serverPickerDiscardTitle'))).toBe(false)
		const [offgridInput] = renderer.root.findAllByProps({ accessibilityLabel: OFFGRID_A11Y })
		expect(offgridInput.props.value).toBe('192.168.1.50')
	})

	it('closes for real once the prompt is confirmed', async () => {
		const renderer = await render(true)
		await selectOffgridAndType(renderer, '192.168.1.50')
		await pressScrim(renderer)

		const confirmButton = findButton(renderer, i18n.t('auth.serverPickerDiscardConfirm'))
		await act(async () => {
			confirmButton?.props.onPress()
		})

		expect(mockOnClose).toHaveBeenCalledTimes(1)
	})

	it('closes immediately when nothing meaningful was typed', async () => {
		const renderer = await render(true)
		// Selecting the preset alone, with no address typed, has nothing worth
		// confirming a loss of.
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})

		await pressScrim(renderer)

		expect(mockOnClose).toHaveBeenCalledTimes(1)
		expect(hasText(renderer, i18n.t('auth.serverPickerDiscardTitle'))).toBe(false)
	})
})

describe('ServerPickerModal, dark theme', () => {
	it('paints only dark colors', async () => {
		const renderer = await render(true, 'dark')
		await act(async () => {
			findRow(renderer, OFFGRID_ROW_LABEL)?.props.onPress()
		})
		expect(lightOnlyColors(renderer.root)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
