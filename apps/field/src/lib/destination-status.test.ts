import { resolveDestinationEyebrow } from './destination-status'

function createTranslator(dictionary: Record<string, string>) {
	return (key: string) => dictionary[key] ?? key
}

describe('resolveDestinationEyebrow', () => {
	const t = createTranslator({
		'field.destination.title': 'Destination',
		'field.destination.onTheWay': 'En route',
		'field.destination.arrived': 'Arrivé',
	})

	it('returns the static title before acceptance', () => {
		expect(resolveDestinationEyebrow(t, { acknowledgedAt: null, arrivedAt: null })).toBe(
			'Destination',
		)
	})

	it('returns "En route" once accepted but not yet arrived', () => {
		expect(
			resolveDestinationEyebrow(t, { acknowledgedAt: new Date().toISOString(), arrivedAt: null }),
		).toBe('En route')
	})

	it('returns "Arrivé" once arrived, superseding "En route"', () => {
		expect(
			resolveDestinationEyebrow(t, {
				acknowledgedAt: new Date().toISOString(),
				arrivedAt: new Date().toISOString(),
			}),
		).toBe('Arrivé')
	})

	it('returns "Arrivé" even when arrivedAt is set without acknowledgedAt (automatic proximity path)', () => {
		expect(
			resolveDestinationEyebrow(t, { acknowledgedAt: null, arrivedAt: new Date().toISOString() }),
		).toBe('Arrivé')
	})
})
