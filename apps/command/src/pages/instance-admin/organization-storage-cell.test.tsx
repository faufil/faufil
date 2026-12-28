import { TRIAL_MAX_STORAGE_BYTES } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { OrganizationStorageCell } from './organization-storage-cell'

// The « Espace » column of the Organisation directory (design-refs/1729, 05-instance).
const i18n = createI18nInstance('fr')
const MB = 1024 * 1024

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderCell(usedBytes: number, limitBytes: number | null) {
	return render(
		<I18nextProvider i18n={i18n}>
			<OrganizationStorageCell usedBytes={usedBytes} limitBytes={limitBytes} />
		</I18nextProvider>,
	)
}

describe('OrganizationStorageCell', () => {
	it('shows the size alone without a limit, and no gauge', () => {
		renderCell(303.6 * MB, null)
		expect(screen.getByText('303,6 Mo')).toBeTruthy()
		expect(screen.queryByRole('meter')).toBeNull()
	})

	it('shows a trial against its limit, with a gauge', () => {
		const used = Math.round(43.1 * MB)
		renderCell(used, TRIAL_MAX_STORAGE_BYTES)
		const meter = screen.getByRole('meter', { name: '43,1 Mo sur 50 Mo' })
		expect(meter.getAttribute('aria-valuenow')).toBe(String(used))
	})

	it('an empty Organisation reads 0 Mo', () => {
		renderCell(0, null)
		expect(screen.getByText('0 Mo')).toBeTruthy()
	})
})
