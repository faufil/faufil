import type { RouteStep } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { maneuverLabel } from './maneuver'

// The arrival step is announced ahead, like a turn, with its distance
// beside it. A past tense ("Vous êtes arrivé") next to "210 m" reads wrong.
const arrival: RouteStep = {
	type: 10,
	instruction: 'Arrive at Rue B',
	name: 'Rue B',
	distanceMeters: 210,
	wayPoints: [0, 1],
}

async function translatorFor(language: 'fr' | 'en') {
	const i18n = createI18nInstance(language)
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	return (key: string, options?: Record<string, string>) => i18n.t(key, options)
}

describe('maneuverLabel for the arrival step', () => {
	it('names it as an upcoming step, without a road name', async () => {
		expect(maneuverLabel(arrival, await translatorFor('fr'))).toBe('Arrivée')
	})

	it('names it "Destination" in English', async () => {
		expect(maneuverLabel(arrival, await translatorFor('en'))).toBe('Destination')
	})
})
