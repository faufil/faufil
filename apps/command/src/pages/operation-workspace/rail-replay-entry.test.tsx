import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Rejeu entry at the bottom of the rail, under « Analyse ».
let experimental = true
vi.mock('./operation-tab-link', () => import('./operation-tab-link-fake'))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { experimental } }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ instanceAdmin: { amExperimental: { queryOptions: () => ({}) } } }),
}))
vi.mock('@/components/ui/tooltip', () => ({
	Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	TooltipContent: () => null,
}))

const { I18nextProvider } = await import('react-i18next')
const { RailReplayEntry } = await import('./rail-replay-entry')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderEntry(expanded: boolean) {
	return render(
		<I18nextProvider i18n={i18n}>
			<RailReplayEntry operationId="op-1" active={false} expanded={expanded} />
		</I18nextProvider>,
	)
}

describe('RailReplayEntry', () => {
	it('reads « Rejeu » under an « Analyse » heading when the rail is expanded', () => {
		experimental = true
		renderEntry(true)
		expect(screen.getByText('Analyse')).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Rejeu' }).textContent).toBe('Rejeu')
	})

	it('keeps only the icon link to the Rejeu, named « Rejeu », when collapsed', () => {
		experimental = true
		renderEntry(false)
		expect(screen.queryByText('Analyse')).toBeNull()
		expect(screen.getByRole('link', { name: 'Rejeu' }).getAttribute('href')).toContain(
			'op-1/timeTravel',
		)
	})

	it('renders nothing without the experimental flag', () => {
		experimental = false
		const { container } = renderEntry(true)
		expect(container.textContent).toBe('')
	})
})
