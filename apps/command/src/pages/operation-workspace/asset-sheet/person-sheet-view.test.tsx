import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Car, Footprints } from 'lucide-react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import { assetSheetSearchSchema } from './asset-sheet-search'
import { batteryCurvePoints } from './battery-curve'
import { PersonSheetView, type PersonSheetViewProps } from './person-sheet-view'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

// Maquette 2203, capture 04: read on 25 December at 15:41:08.
const at = (hours: number, minutes: number, seconds = 0) =>
	new Date(2026, 11, 25, hours, minutes, seconds)
const NOW = at(15, 41, 8)

const ADMIN_VIEW: PersonSheetViewProps = {
	now: NOW,
	person: {
		userId: 'u1',
		name: 'Marion Peyre',
		role: 'MEMBER',
		lastPosition: { capturedAt: at(15, 41), accuracy: 6, batteryLevel: 77 },
		email: 'marion@example.org',
		batteryHistory: [
			{ capturedAt: at(10, 32), level: 98 },
			{ capturedAt: at(13, 0), level: 88 },
			{ capturedAt: at(15, 41), level: 77 },
		],
	},
	image: null,
	backLabel: 'Binôme Laval',
	onBack: () => undefined,
	crews: [
		{
			assetId: 'a1',
			name: 'Binôme Laval',
			icon: Footprints,
			startedAt: at(11, 6),
			endedAt: null,
			onOpen: () => undefined,
		},
		{
			assetId: 'a2',
			name: '4x4 Die',
			icon: Car,
			startedAt: at(10, 32),
			endedAt: at(11, 6),
			onOpen: null,
		},
	],
	onViewPositions: () => undefined,
	changeAsset: { sections: () => [], onPick: () => undefined },
}

// What the server sends a Membre (no e-mail, no past battery) and an Observateur (nor
// the Moyens the person crewed).
const MEMBER_VIEW: PersonSheetViewProps = {
	...ADMIN_VIEW,
	person: { ...ADMIN_VIEW.person, email: null, batteryHistory: null },
}
const OBSERVER_VIEW: PersonSheetViewProps = {
	...MEMBER_VIEW,
	crews: null,
	changeAsset: null,
}

function renderView(props: PersonSheetViewProps) {
	return render(
		<I18nextProvider i18n={i18n}>
			<PersonSheetView {...props} />
		</I18nextProvider>,
	)
}

describe('PersonSheetView', () => {
	it('shows an Admin the name, Rôle, e-mail, phone, battery curve and Moyens', () => {
		renderView(ADMIN_VIEW)
		expect(screen.getByRole('heading', { name: 'Marion Peyre' })).toBeTruthy()
		expect(screen.getByText('Membre, marion@example.org')).toBeTruthy()
		const phone = screen.getByRole('region', { name: 'Téléphone' })
		expect(phone.textContent).toContain('Dernière position')
		expect(phone.textContent).toContain('il y a 8 s')
		expect(phone.textContent).toContain('6 m')
		expect(phone.textContent).toContain('77 %')
		const moyens = screen.getByRole('region', { name: "Moyens de l'opération" })
		expect(moyens.textContent).toContain('Depuis 11:06')
		expect(moyens.textContent).toContain('10:32 à 11:06')
		expect(screen.getByRole('button', { name: /Changer de moyen/ })).toBeTruthy()
	})

	it('describes the battery curve in words', () => {
		renderView(ADMIN_VIEW)
		expect(
			screen.getByRole('img', { name: 'Batterie de 98 % à 77 % entre 10:32 et 15:41' }),
		).toBeTruthy()
	})

	it('shows a Membre neither the e-mail nor the curve', () => {
		renderView(MEMBER_VIEW)
		expect(screen.getByText('Membre')).toBeTruthy()
		expect(screen.queryByText(/marion@example.org/)).toBeNull()
		expect(screen.queryByTestId('battery-curve')).toBeNull()
		expect(screen.getByRole('region', { name: "Moyens de l'opération" })).toBeTruthy()
	})

	it('shows an Observateur the name, the Rôle and the phone only', () => {
		renderView(OBSERVER_VIEW)
		expect(screen.getByRole('heading', { name: 'Marion Peyre' })).toBeTruthy()
		expect(screen.getByRole('region', { name: 'Téléphone' })).toBeTruthy()
		expect(screen.queryByTestId('battery-curve')).toBeNull()
		expect(screen.queryByRole('region', { name: "Moyens de l'opération" })).toBeNull()
		expect(screen.queryByRole('button', { name: /Changer de moyen/ })).toBeNull()
	})

	it('leaves out the battery line, without « 0 % », when the phone does not give it', () => {
		renderView({
			...ADMIN_VIEW,
			person: {
				...ADMIN_VIEW.person,
				lastPosition: { capturedAt: at(15, 41), accuracy: 6, batteryLevel: null },
				batteryHistory: [],
			},
		})
		const phone = screen.getByRole('region', { name: 'Téléphone' })
		expect(phone.textContent).not.toContain('Batterie')
		expect(phone.textContent).not.toContain('%')
		expect(screen.queryByTestId('battery-curve')).toBeNull()
	})

	it('says when no position was received, with no position lines', () => {
		renderView({ ...MEMBER_VIEW, person: { ...MEMBER_VIEW.person, lastPosition: null } })
		const phone = screen.getByRole('region', { name: 'Téléphone' })
		expect(phone.textContent).toContain('Aucune position reçue')
		expect(phone.textContent).not.toContain('Batterie')
		expect(phone.textContent).not.toContain('Précision')
	})

	it('goes back to the Moyen, opens another Moyen and the recorded positions', async () => {
		const user = userEvent.setup()
		const onBack = vi.fn()
		const onOpen = vi.fn()
		const onViewPositions = vi.fn()
		const [current, previous] = ADMIN_VIEW.crews ?? []
		renderView({
			...ADMIN_VIEW,
			onBack,
			onViewPositions,
			crews: [{ ...(current as NonNullable<typeof current>), onOpen }, previous as never],
		})
		await user.click(screen.getByRole('button', { name: 'Binôme Laval' }))
		expect(onBack).toHaveBeenCalledOnce()
		await user.click(screen.getByRole('button', { name: /Binôme Laval\s*Depuis 11:06/ }))
		expect(onOpen).toHaveBeenCalledOnce()
		// A Moyen Pilotage no longer shows is a line, not a button.
		expect(screen.queryByRole('button', { name: /4x4 Die/ })).toBeNull()
		await user.click(screen.getByRole('button', { name: 'Voir les positions' }))
		expect(onViewPositions).toHaveBeenCalledOnce()
	})
})

describe('batteryCurvePoints', () => {
	it('puts time across and 100 % at the top', () => {
		expect(
			batteryCurvePoints([
				{ capturedAt: at(10, 0), level: 100 },
				{ capturedAt: at(11, 0), level: 50 },
				{ capturedAt: at(12, 0), level: 0 },
			]),
		).toBe('0,0 150,24 300,48')
	})
})

describe('assetSheetSearchSchema, person', () => {
	it('keeps the person whose sheet is open over the Moyen, and drops an empty one', () => {
		const asset = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
		expect(assetSheetSearchSchema.parse({ asset, person: 'user-1' }).person).toBe('user-1')
		expect(assetSheetSearchSchema.parse({ asset, person: '' }).person).toBeUndefined()
	})
})
