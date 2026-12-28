import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { ReplayPositionBanner } from './replay-position-banner'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const NOW = new Date(2026, 11, 21, 18, 17, 28).getTime()

function renderBanner(props: { isLive: boolean; selectedTime?: number; onGoLive?: () => void }) {
	return render(
		<I18nextProvider i18n={i18n}>
			<ReplayPositionBanner
				isLive={props.isLive}
				selectedTime={props.selectedTime ?? NOW}
				now={NOW}
				isLoadingHistory={false}
				onGoLive={props.onGoLive}
			/>
		</I18nextProvider>,
	)
}

describe('ReplayPositionBanner', () => {
	it('in the past, says the instant shown, how long ago, and offers the way back', () => {
		const onGoLive = vi.fn()
		const past = new Date(2026, 11, 21, 15, 16, 42).getTime()
		renderBanner({ isLive: false, selectedTime: past, onGoLive })

		expect(screen.getByText('Position au')).toBeTruthy()
		expect(screen.getByText(/15:16:42/)).toBeTruthy()
		expect(screen.getByText(/il y a 3 h 01/)).toBeTruthy()
		expect(screen.queryByText('En direct')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Revenir au direct' }))
		expect(onGoLive).toHaveBeenCalledOnce()
	})

	it('at the live edge, says « En direct » with no button', () => {
		renderBanner({ isLive: true })

		expect(screen.getByText('En direct')).toBeTruthy()
		expect(screen.queryByText('Position au')).toBeNull()
		expect(screen.queryByRole('button')).toBeNull()
	})

	it('on a phone, says the instant shown without its own way back', () => {
		const past = new Date(2026, 11, 21, 15, 16, 42).getTime()
		renderBanner({ isLive: false, selectedTime: past })

		expect(screen.getByText(/15:16:42/)).toBeTruthy()
		expect(screen.queryByRole('button')).toBeNull()
	})
})
