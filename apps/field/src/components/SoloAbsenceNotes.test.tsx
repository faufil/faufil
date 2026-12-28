import TestRenderer, { act } from 'react-test-renderer'

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'fr' } }),
}))

import { SoloAbsenceNotes } from './SoloAbsenceNotes'

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000)

async function warned(durationMinutes: number, plannedEndAt: Date | null) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<SoloAbsenceNotes
				durationMinutes={durationMinutes}
				plannedEndAt={plannedEndAt}
				failed={null}
			/>,
		)
	})
	const found = renderer.root.findAllByProps({ testID: 'solo-absence-past-end' }).length > 0
	renderer.unmount()
	return found
}

// « Partir sans réseau » says it before confirming when the absence outlasts the end.
describe('SoloAbsenceNotes', () => {
	it('says nothing when the absence ends before the planned end', async () => {
		expect(await warned(60, inMinutes(120))).toBe(false)
	})

	it('says when the absence runs past the planned end', async () => {
		expect(await warned(240, inMinutes(120))).toBe(true)
	})

	it('says nothing without a planned end', async () => {
		expect(await warned(240, null)).toBe(false)
	})
})
