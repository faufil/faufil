import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

// Same seam/rationale as MapScreen.test.tsx's own mock: the AppState default
// under Jest leaves `useTimeoutWhenActive` disabled, so the foreground-ticking tests below
// need it pinned to `true`; the background-specific behavior gets its own describe block
// with its own value.
let mockAppActive = true
jest.mock('./useAppStateActive', () => ({
	useAppStateActive: () => mockAppActive,
}))

import { useRelativeTimeLabel } from './useRelativeTimeLabel'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function Probe({ since }: { since: Date | null }) {
	const label = useRelativeTimeLabel(since)
	return createElement(Text, null, label ?? '')
}

async function renderProbe(since: Date | null) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			createElement(I18nextProvider, { i18n }, createElement(Probe, { since })),
		)
	})
	return renderer
}

function labelOf(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root.findByType(Text).props.children
}

beforeEach(() => {
	jest.useFakeTimers()
	jest.setSystemTime(new Date('2026-07-27T10:00:00Z'))
	mockAppActive = true
})

afterEach(() => {
	jest.useRealTimers()
})

describe('useRelativeTimeLabel', () => {
	it('returns null (rendered as empty) when since is null', async () => {
		const renderer = await renderProbe(null)
		expect(labelOf(renderer)).toBe('')
	})

	it('formats a sub-minute duration in seconds', async () => {
		const renderer = await renderProbe(new Date('2026-07-27T09:59:45Z'))
		expect(labelOf(renderer)).toBe('Il y a 15 s')
	})

	it('formats a minute-plus duration in minutes', async () => {
		const renderer = await renderProbe(new Date('2026-07-27T09:57:00Z'))
		expect(labelOf(renderer)).toBe('Il y a 3 min')
	})

	it('ticks every second while under a minute, updating the rendered label without remounting', async () => {
		const renderer = await renderProbe(new Date('2026-07-27T09:59:50Z')) // 10s ago
		expect(labelOf(renderer)).toBe('Il y a 10 s')

		await act(async () => {
			jest.advanceTimersByTime(1000)
		})
		expect(labelOf(renderer)).toBe('Il y a 11 s')
	})

	it('slows to a 10s cadence once past the minute mark, instead of continuing to tick every second', async () => {
		const renderer = await renderProbe(new Date('2026-07-27T09:59:01Z')) // 59s ago
		expect(labelOf(renderer)).toBe('Il y a 59 s')

		// The tick scheduled while still under a minute crosses the 60s boundary.
		await act(async () => {
			jest.advanceTimersByTime(1000)
		})
		expect(labelOf(renderer)).toBe('Il y a 1 min')

		// From here the next tick is scheduled 10s out, not 1s — advancing by
		// only 1s must not produce another re-render/label change.
		await act(async () => {
			jest.advanceTimersByTime(1000)
		})
		expect(labelOf(renderer)).toBe('Il y a 1 min')

		// The 10s-cadence tick fires (70s elapsed — still floor(70/60) = 1 min),
		// then another minute's worth of 10s ticks passes (elapsed reaches 120s).
		await act(async () => {
			jest.advanceTimersByTime(9000)
		})
		expect(labelOf(renderer)).toBe('Il y a 1 min')

		await act(async () => {
			jest.advanceTimersByTime(50_000)
		})
		expect(labelOf(renderer)).toBe('Il y a 2 min')
	})
})

// /Sentry FIELD-2 — mounted on AssetScreen, a permanently-mounted tab screen
// (no `unmountOnBlur`), so this ticked all through the 4h34 background session in FIELD-2.
describe('useRelativeTimeLabel backgrounding', () => {
	it('does not tick while backgrounded, and the label catches up on its own once foreground (no explicit tick needed — it recomputes from the real clock on the next render)', async () => {
		mockAppActive = false
		const renderer = await renderProbe(new Date('2026-07-27T09:59:50Z')) // 10s ago
		expect(labelOf(renderer)).toBe('Il y a 10 s')

		await act(async () => {
			jest.advanceTimersByTime(30_000)
		})
		// No re-render was forced, but the label is still recomputed against the real
		// (fake) clock on whatever render already happened — this asserts no *tick*
		// occurred, not that time froze.
		expect(labelOf(renderer)).toBe('Il y a 10 s')

		mockAppActive = true
		await act(async () => {
			renderer.update(
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(Probe, { since: new Date('2026-07-27T09:59:50Z') }),
				),
			)
		})
		expect(labelOf(renderer)).toBe('Il y a 40 s')
	})
})
