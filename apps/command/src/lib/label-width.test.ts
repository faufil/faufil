import { afterEach, describe, expect, it, vi } from 'vitest'
import { measureLabelWidth } from './label-width'
import { ASSET_LABEL_FONT } from './marker-label-fonts'

describe('measureLabelWidth', () => {
	it('falls back to a per-character estimate when no canvas measurement is available', () => {
		// jsdom/node have no real text metrics; the estimate must still scale with the name
		// and include the box padding.
		const short = measureLabelWidth('VSAV 1', '12px Lato', 8)
		const long = measureLabelWidth('Véhicule de secours routier 12', '12px Lato', 8)
		expect(short).toBeGreaterThan(8)
		expect(long).toBeGreaterThan(short)
	})

	it('returns the same width for the same text (memoised)', () => {
		expect(measureLabelWidth('FPT 3', '12px Lato', 8)).toBe(
			measureLabelWidth('FPT 3', '12px Lato', 8),
		)
	})
})

describe('measureLabelWidth before the font has loaded', () => {
	afterEach(() => {
		vi.restoreAllMocks()
		vi.resetModules()
		Reflect.deleteProperty(document, 'fonts')
	})

	async function setup(loaded: { value: boolean }) {
		vi.resetModules()
		let width = 40
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
			font: '',
			measureText: () => ({ width }),
		} as unknown as CanvasRenderingContext2D)
		Object.defineProperty(document, 'fonts', {
			configurable: true,
			value: { check: () => loaded.value },
		})
		const { measureLabelWidth } = await import('./label-width')
		return {
			measure: () => measureLabelWidth('VSAV 1', ASSET_LABEL_FONT, 0),
			setWidth: (next: number) => {
				width = next
			},
		}
	}

	it('measures again once the font is there, instead of keeping the fallback width', async () => {
		const loaded = { value: false }
		const { measure, setWidth } = await setup(loaded)
		expect(measure()).toBe(40)

		loaded.value = true
		setWidth(52)
		expect(measure()).toBe(52)
	})

	it('keeps the width once measured with the loaded font', async () => {
		const { measure, setWidth } = await setup({ value: true })
		expect(measure()).toBe(40)
		setWidth(52)
		expect(measure()).toBe(40)
	})
})
