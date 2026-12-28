import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const { I18nextProvider } = await import('react-i18next')
const { QueryState } = await import('./query-state')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderState(props: Partial<React.ComponentProps<typeof QueryState>>) {
	return render(
		<I18nextProvider i18n={i18n}>
			<QueryState isError={false} onRetry={vi.fn()} errorLabel="error" {...props} />
		</I18nextProvider>,
	)
}

describe('QueryState', () => {
	it('renders the loading label while loading', () => {
		renderState({ isLoading: true, loadingLabel: 'Chargement…' })
		expect(screen.getByText('Chargement…')).toBeTruthy()
	})

	it('renders the error label with a Retry button on error, not the empty label', () => {
		renderState({ isError: true, isEmpty: true, errorLabel: 'Échec.', emptyLabel: 'Vide.' })
		expect(screen.getByText('Échec.')).toBeTruthy()
		expect(screen.queryByText('Vide.')).toBeNull()
		expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
	})

	it('calls onRetry when the Retry button is clicked', async () => {
		const user = userEvent.setup()
		const onRetry = vi.fn()
		renderState({ isError: true, onRetry, errorLabel: 'Échec.' })

		await user.click(screen.getByRole('button', { name: 'Réessayer' }))

		expect(onRetry).toHaveBeenCalledTimes(1)
	})

	it('renders the empty label when not loading, not errored, and empty', () => {
		renderState({ isEmpty: true, emptyLabel: 'Rien ici.' })
		expect(screen.getByText('Rien ici.')).toBeTruthy()
	})

	it('renders nothing when loaded, not errored, and not empty', () => {
		const { container } = renderState({})
		expect(container.textContent).toBe('')
	})
})
