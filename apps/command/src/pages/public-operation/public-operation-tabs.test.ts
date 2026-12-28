import { describe, expect, it } from 'vitest'

import { TABS } from './public-phone'

// The public-link visitor never gets the Fichiers tab (its procedure refuses them too,
// see message-files.integration.test.ts): they see that a file is there, never its name.
describe('public link tabs', () => {
	it('has no Fichiers tab', () => {
		expect(TABS.map((tab) => tab.id)).toEqual([
			'equipes',
			'poi',
			'messages',
			'journal',
			'timeTravel',
		])
	})
})
