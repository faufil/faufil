import type { RouteStep } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { maneuverLabel } from './maneuver'

const i18n = createI18nInstance('fr')
const t = (key: string, options?: Record<string, string>) => i18n.t(key, options)

function step(overrides: Partial<RouteStep>): RouteStep {
	return {
		type: 1,
		instruction: 'Turn right onto Rue B',
		name: 'Rue B',
		distanceMeters: 100,
		wayPoints: [0, 1],
		...overrides,
	}
}

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

describe('maneuverLabel', () => {
	it('localizes a turn and appends the road name', () => {
		expect(maneuverLabel(step({ type: 1, name: 'Rue B' }), t)).toBe('Tournez à droite sur Rue B')
	})

	it('localizes a turn without a road name (no "sur")', () => {
		expect(maneuverLabel(step({ type: 0, name: null }), t)).toBe('Tournez à gauche')
	})

	it('falls back to the raw ORS instruction for an unrecognized maneuver type', () => {
		expect(maneuverLabel(step({ type: 99, instruction: 'Board the ferry' }), t)).toBe(
			'Board the ferry',
		)
	})
})
