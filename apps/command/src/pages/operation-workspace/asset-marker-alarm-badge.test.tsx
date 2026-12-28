import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { NO_MARKER_BADGES } from '@/lib/asset-marker-badges'
import type { MoyenAlarmCause } from '@/lib/moyen-alarm'

import { AssetMarkerBadgesView } from './asset-marker-badges-view'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderAlarm(alarm: MoyenAlarmCause) {
	render(
		<I18nextProvider i18n={i18n}>
			<AssetMarkerBadgesView badges={{ ...NO_MARKER_BADGES, alarm }} />
		</I18nextProvider>,
	)
}

describe('AssetMarkerBadgesView: open Alerte', () => {
	it('names a SOS for a screen reader, with its own icon', () => {
		renderAlarm('sos')
		const alarm = screen.getByRole('img', { name: 'Alerte : SOS' })
		expect(alarm.dataset.testid).toBe('asset-marker-badge-alarm')
		expect(alarm.dataset.cause).toBe('sos')
		expect(alarm.querySelector('.lucide-siren')).not.toBeNull()
		expect(screen.queryByTestId('asset-marker-badge-solo')).toBeNull()
	})

	it.each([
		['check_in_missed', 'Check-in manqué'],
		['no_movement', 'Immobilité'],
		['signal_lost', 'Perte de signal'],
	] as const)('names %s by its cause, with the warning icon', (cause, label) => {
		renderAlarm(cause)
		const alarm = screen.getByRole('img', { name: `Alerte : ${label}` })
		expect(alarm.querySelector('.lucide-siren')).toBeNull()
		expect(alarm.querySelector('.lucide-triangle-alert')).not.toBeNull()
	})
})
