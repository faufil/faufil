import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import type { AssetRowItemProps } from '../asset-row-item'
import { BASE_ASSET } from '../asset-row-test-utils'
import type { AssetSheetNowActions, AssetSheetNowData } from '../asset-sheet/asset-sheet-types'
import type { AssetRow } from '../dialogs'
import { PhoneAssetSheetHeader } from './phone-asset-sheet-header'
import { PhoneAssetSheetNow } from './phone-asset-sheet-now'

const i18n = createI18nInstance('fr')
if (!i18n.isInitialized) {
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
}

const NOW = new Date(2026, 11, 25, 15, 35)
const at = (hours: number, minutes: number) => new Date(2026, 11, 25, hours, minutes)

const EMPTY: AssetSheetNowData = {
	now: NOW,
	statusCode: 'en_route',
	alarm: null,
	checkIn: null,
	position: null,
	destination: null,
	soloOuting: null,
	tourStops: [],
	crew: [],
	lastMessage: null,
	lastTrip: null,
}

const NO_ACTIONS: AssetSheetNowActions = {
	onAcknowledgeAlert: null,
	dispatchToAlarm: null,
	onEndSoloOuting: null,
	onSendToNextPoint: null,
	routingLink: null,
	onPlaceOnMap: null,
	assignPerson: null,
	onReply: null,
}

const DESTINATION: NonNullable<AssetSheetNowData['destination']> = {
	name: 'Fumée aperçue, bois de Laval',
	distanceMeters: 921,
	durationSeconds: 15 * 60,
	approximate: false,
	progress: 0.4,
	startedAt: at(15, 20),
	acknowledgedAt: null,
	arrivedAt: null,
}

const CREW: AssetSheetNowData['crew'] = [
	{ userId: 'u1', name: 'Marion Peyre', image: null, since: at(11, 6), battery: 77 },
	{ userId: 'u2', name: 'Joël Grange', image: null, since: at(11, 8), battery: 18 },
]

function rowPropsWith(
	presentation: Partial<AssetRowItemProps['presentation']> = {},
	handlers: Partial<AssetRowItemProps['handlers']> = {},
): AssetRowItemProps {
	return {
		asset: {
			row: { ...BASE_ASSET, name: 'Binôme Laval', statusId: 'status-1' } as AssetRow,
			statuses: [
				{ id: 'status-1', code: 'en_route', label: 'En route', color: '#2563eb' },
			] as AssetRowItemProps['asset']['statuses'],
			assetTypes: [],
			crew: [],
			presenceByUser: new Map(),
			position: undefined,
			dispatchProgress: null,
		},
		presentation: {
			selected: false,
			editMode: false,
			canManage: true,
			editRefused: false,
			isReadOnlyViewer: false,
			expanded: false,
			...presentation,
		},
		handlers: {
			onToggleSelect: vi.fn(),
			onToggleExpand: vi.fn(),
			onRecallDestination: vi.fn(),
			onSendToPoi: vi.fn(),
			assignPerson: null,
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onViewOnMap: vi.fn(),
			onPlaceOnMap: vi.fn(),
			onChangeStatus: vi.fn(),
			onRemoveFromTeam: vi.fn(),
			onUnassignUser: vi.fn(),
			onViewDebugPositions: vi.fn(),
			onMessage: vi.fn(),
			onStartSoloOuting: vi.fn(),
			...handlers,
		},
	}
}

function renderNow(
	data: Partial<AssetSheetNowData>,
	{
		rowProps = rowPropsWith(),
		actions = {},
		withActions = true,
	}: {
		rowProps?: AssetRowItemProps
		actions?: Partial<AssetSheetNowActions>
		withActions?: boolean
	} = {},
) {
	return render(
		<I18nextProvider i18n={i18n}>
			<PhoneAssetSheetNow
				data={{ ...EMPTY, ...data }}
				actions={{ ...NO_ACTIONS, ...actions }}
				rowProps={rowProps}
				withActions={withActions}
			/>
		</I18nextProvider>,
	)
}

describe('« Maintenant » on a phone (maquette 2557 capture 03)', () => {
	it('shows the status, the destination, the crew and the battery in that order', () => {
		renderNow({ destination: DESTINATION, crew: CREW })
		const status = screen.getByRole('button', { name: 'Statut : En route, changer' })
		const destination = screen.getByRole('region', { name: 'Destination' })
		const crew = screen.getByRole('region', { name: 'Équipage' })
		const battery = screen.getByText('18 %, Joël Grange')
		const order = [status, destination, crew, battery]
		for (let i = 1; i < order.length; i++) {
			expect(
				order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy()
		}
		expect(within(destination).getByText('Fumée aperçue, bois de Laval')).toBeTruthy()
		expect(within(destination).getByText('921 m · 15 min')).toBeTruthy()
		expect(within(destination).getByText('Départ à 15:20')).toBeTruthy()
	})

	it('cancels the destination from its line', async () => {
		const onRecallDestination = vi.fn()
		renderNow({ destination: DESTINATION }, { rowProps: rowPropsWith({}, { onRecallDestination }) })
		await userEvent.click(screen.getByRole('button', { name: 'Annuler la destination' }))
		expect(onRecallDestination).toHaveBeenCalledOnce()
	})

	it('removes a person from the Moyen and opens their sheet', async () => {
		const onUnassignUser = vi.fn()
		const onOpenPerson = vi.fn()
		renderNow(
			{ crew: CREW },
			{ rowProps: rowPropsWith({}, { onUnassignUser }), actions: { onOpenPerson } },
		)
		await userEvent.click(screen.getByRole('button', { name: 'Retirer Joël Grange du Moyen' }))
		expect(onUnassignUser).toHaveBeenCalledWith('u2')
		await userEvent.click(screen.getByRole('button', { name: 'Ouvrir la fiche de Marion Peyre' }))
		expect(onOpenPerson).toHaveBeenCalledWith('u1')
	})

	it('adds a person through the « Affecter » picker', () => {
		renderNow(
			{ crew: [] },
			{ actions: { assignPerson: (trigger) => <div data-testid="picker">{trigger}</div> } },
		)
		expect(screen.getByText('Sans utilisateur')).toBeTruthy()
		const picker = screen.getByTestId('picker')
		expect(within(picker).getByRole('button', { name: 'Affecter une personne' })).toBeTruthy()
	})

	it('offers no gesture to an Observateur or on a closed Operation', () => {
		// An Observateur's row has no « Annuler la destination » (asset-row-props.ts).
		const { unmount } = renderNow(
			{ destination: DESTINATION, crew: CREW },
			{ rowProps: rowPropsWith({ isReadOnlyViewer: true }, { onRecallDestination: null }) },
		)
		expect(screen.queryByRole('button', { name: /^Retirer/ })).toBeNull()
		expect(screen.queryByRole('button', { name: /Statut/ })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Annuler la destination' })).toBeNull()
		expect(screen.getByText('En route')).toBeTruthy()
		unmount()

		renderNow({ destination: DESTINATION, crew: CREW }, { withActions: false })
		expect(screen.queryByRole('button', { name: /^Retirer/ })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Annuler la destination' })).toBeNull()
	})

	it('says « Sur place » once arrived, and shows one battery without a name', () => {
		renderNow({
			destination: { ...DESTINATION, arrivedAt: at(15, 30) },
			crew: [CREW[0]],
		})
		const onSite = screen.getByRole('region', { name: 'Sur place' })
		expect(within(onSite).getByText('Arrivée à 15:30, il y a 5 min')).toBeTruthy()
		expect(screen.getByText('77 %')).toBeTruthy()
	})
})

describe('Header of a Moyen’s sheet on a phone', () => {
	function renderHeader(data: Partial<AssetSheetNowData>, onClose = vi.fn()) {
		render(
			<I18nextProvider i18n={i18n}>
				<PhoneAssetSheetHeader
					rowProps={rowPropsWith()}
					teamName="Patrouilles"
					data={{ ...EMPTY, ...data }}
					onClose={onClose}
					titleRef={null}
				/>
			</I18nextProvider>,
		)
		return onClose
	}

	it('shows the Équipe and the last position, and closes with its cross', async () => {
		const onClose = renderHeader({
			position: { lat: 44.7, lon: 5.4, accuracy: 6, speed: null, capturedAt: at(15, 34) },
		})
		expect(screen.getByText('Patrouilles · vu il y a 1 min')).toBeTruthy()
		await userEvent.click(screen.getByRole('button', { name: 'Fermer la fiche' }))
		expect(onClose).toHaveBeenCalledOnce()
	})

	it('offers « Changer de POI » while the Moyen has a destination', () => {
		renderHeader({ destination: DESTINATION })
		expect(screen.getByRole('button', { name: 'Changer de POI' })).toBeTruthy()
	})

	it('offers « Envoyer » without a destination', () => {
		renderHeader({})
		expect(screen.getByRole('button', { name: 'Envoyer' })).toBeTruthy()
		expect(screen.getByRole('button', { name: /Localiser|Placer sur la carte/ })).toBeTruthy()
	})
})
