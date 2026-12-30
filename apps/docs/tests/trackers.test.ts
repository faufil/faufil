import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN_DIR, FR_DIR } from '../scripts/heading-ids'
import { TRACKERS, type Text } from '../src/trackers'

const both = (text: Text) => (typeof text === 'string' ? [text] : [text.fr, text.en])

describe('trackers compatibles', () => {
	it('ne répète aucun identifiant', () => {
		const ids = TRACKERS.map((tracker) => tracker.id)
		expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
	})

	it.each(TRACKERS.map((tracker) => [tracker.id, tracker] as const))(
		'%s : textes et source',
		(_, tracker) => {
			const { maker, name, description, protocol, range, battery, subscription, source } = tracker
			for (const text of [maker, name, description, protocol, range, subscription, source.label])
				for (const value of both(text)) expect(value.trim()).not.toBe('')
			if (battery) for (const value of both(battery)) expect(value.trim()).not.toBe('')
			expect(source.url).toMatch(/^(https:\/\/|\/)/)
		},
	)

	it('un appareil « Prévu » n’annonce aucune fonction disponible', () => {
		const wrong = TRACKERS.filter(
			(tracker) => tracker.level !== 'supported' && Object.values(tracker.features).includes('yes'),
		)
		expect(wrong.map((tracker) => tracker.id)).toEqual([])
	})

	it.each([FR_DIR, EN_DIR])('la page de %s montre le catalogue', (dir) => {
		const page = readFileSync(join(dir, 'app-coordination', 'trackers-compatibles.mdx'), 'utf8')
		expect(page).toContain('<TrackerCatalog />')
	})
})
