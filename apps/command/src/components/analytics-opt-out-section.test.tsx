import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import { type AnalyticsEnv, createAnalytics } from '@/lib/analytics'

import { AnalyticsOptOutSection } from './analytics-opt-out-section'

function analyticsWith(config: AnalyticsEnv['config']) {
	const values = new Map<string, string>()
	const storage = {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	} as Storage
	const fetch = vi.fn(async () => new Response(null))
	return {
		fetch,
		analytics: createAnalytics({
			config,
			fetch,
			storage: () => storage,
			doNotTrack: () => false,
			hostname: () => 'faufil.app',
			referrer: () => '',
		}),
	}
}

function renderSection(analytics: ReturnType<typeof createAnalytics>) {
	return render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<AnalyticsOptOutSection analytics={analytics} />
		</I18nextProvider>,
	)
}

describe('AnalyticsOptOutSection', () => {
	it('is absent when the instance measures nothing', () => {
		const { container } = renderSection(analyticsWith(undefined).analytics)
		expect(container.innerHTML).toBe('')
	})

	it('stops all requests once switched off', async () => {
		const { analytics, fetch } = analyticsWith({ url: 'https://stats.example', siteId: 's' })
		renderSection(analytics)
		const toggle = screen.getByRole('switch', { name: 'Compter mes visites' })
		expect(toggle.getAttribute('aria-checked')).toBe('true')

		await userEvent.click(toggle)

		expect(toggle.getAttribute('aria-checked')).toBe('false')
		analytics.trackPage('/', '/')
		expect(fetch).not.toHaveBeenCalled()
	})
})
