import { Text } from 'react-native'
import type TestRenderer from 'react-test-renderer'

import { mockState, openRow, renderProfileScreen } from './ProfileScreen.test-harness'

function texts(renderer: TestRenderer.ReactTestRenderer): unknown[] {
	return renderer.root.findAllByType(Text).map((node) => node.props.children)
}

// After a relaunch the last send is only read back from storage: its age is
// shown, the badge waits, and it never reads "Jamais" or green.
describe('ProfileScreen last send after a relaunch', () => {
	it('waits, showing the age of the send read back', async () => {
		mockState.lastReportedAt = new Date(Date.now() - 5 * 60_000)
		mockState.hasSentSinceLaunch = false
		const renderer = await renderProfileScreen()
		expect(texts(renderer)).toContain('En attente d’envoi')
		expect(texts(renderer)).not.toContain('Position transmise')

		await openRow(renderer, 'En attente d’envoi')
		const values = texts(renderer)
		expect(values).not.toContain('Jamais')
		expect(values.some((value) => typeof value === 'string' && value.startsWith('Il y a'))).toBe(
			true,
		)
	})

	it('waits with "Jamais" when no send is known', async () => {
		const renderer = await renderProfileScreen()
		expect(texts(renderer)).toContain('En attente d’envoi')

		await openRow(renderer, 'En attente d’envoi')
		expect(texts(renderer)).toContain('Jamais')
	})

	it('turns green on the first send accepted since launch', async () => {
		mockState.lastReportedAt = new Date()
		mockState.hasSentSinceLaunch = true
		const renderer = await renderProfileScreen()
		expect(texts(renderer)).toContain('Position transmise')
	})

	it('shows the read-back time instead of "Jamais" while paused', async () => {
		mockState.isPaused = true
		mockState.lastReportedAt = new Date('2026-08-30T10:00:00Z')
		mockState.hasSentSinceLaunch = false
		const renderer = await renderProfileScreen()
		await openRow(renderer, 'Position non transmise')
		expect(texts(renderer)).not.toContain('Jamais')
	})
})
