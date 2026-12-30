import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'

import type { MeasureEntries } from '../map-measure/measure-entries'
import { PhoneSelectionMeasureItems } from './phone-selection-bar'

const i18n = createI18nInstance('fr')
const entries: MeasureEntries = {
	...{ available: true, measureFrom: vi.fn(), nearestTo: vi.fn(), accessOf: vi.fn() },
	...{ betweenAmong: vi.fn(), hasArea: (id: string) => id !== 'drone' },
}
const ws = {
	phoneSheet: { measureEntries: { current: entries as MeasureEntries | null } },
	phoneSelection: { finish: vi.fn() },
	selectedAssetIds: new Set(['a', 'b', 'drone']),
}

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	vi.clearAllMocks()
	ws.phoneSheet.measureEntries.current = entries
	entries.available = true
})

const show = () =>
	render(
		<I18nextProvider i18n={i18n}>
			<DropdownMenu open>
				<DropdownMenuContent>
					<PhoneSelectionMeasureItems ws={ws as never} />
				</DropdownMenuContent>
			</DropdownMenu>
		</I18nextProvider>,
	)

describe('PhoneSelectionMeasureItems', () => {
	it('« Mesurer »: « Entre moyens » among the selection, and leaves « Sélectionner »', () => {
		show()
		fireEvent.click(screen.getByRole('menuitem', { name: 'Mesurer' }))
		expect(entries.betweenAmong).toHaveBeenCalledWith(['a', 'b', 'drone'])
		expect(ws.phoneSelection.finish).toHaveBeenCalled()
	})

	it('« Zone d’accès »: ticks the selection, and leaves « Sélectionner »', () => {
		show()
		fireEvent.click(screen.getByRole('menuitem', { name: 'Zone d’accès' }))
		expect(entries.accessOf).toHaveBeenCalledWith(['a', 'b', 'drone'])
		expect(ws.phoneSelection.finish).toHaveBeenCalled()
	})

	it('is absent where « Mesurer » is (Rejeu, Opération close, Observateur)', () => {
		entries.available = false
		show()
		expect(screen.queryByRole('menuitem', { name: 'Mesurer' })).toBeNull()
	})
})
