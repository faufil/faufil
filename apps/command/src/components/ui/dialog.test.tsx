import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { Dialog, DialogContent, DialogFooter, DialogTitle } from './dialog'

// The close buttons of every window come from the locale files, not a hard-coded
// « Close ».
const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('Dialog close buttons', () => {
	it('names both close buttons « Fermer » in French', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<Dialog open>
					<DialogContent aria-describedby={undefined}>
						<DialogTitle>Titre</DialogTitle>
						<DialogFooter showCloseButton />
					</DialogContent>
				</Dialog>
			</I18nextProvider>,
		)
		expect(screen.getAllByRole('button', { name: 'Fermer' })).toHaveLength(2)
		expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
	})
})
