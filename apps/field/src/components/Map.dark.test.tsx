import type { NextManeuver } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react-native'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { TextInput, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi, SubmitOutcome } from '../hooks/useFieldOutbox'
import type { SosApi } from '../hooks/useSos'
import type { SosHoldApi } from '../hooks/useSosHold'
import type { TourGestures } from '../hooks/useTourGestures'
import { buildTourView } from '../lib/tour-view'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { mapColors } from '../theme/map-colors'
import { AddPoiSheet } from './AddPoiSheet'
import { DestinationCard, type DestinationCardProps } from './DestinationCard'
import { DestinationSheet } from './DestinationSheet'
import { MapDisplaySheet, type MapDisplaySheetProps } from './MapDisplaySheet'
import { MapReticle } from './MapReticle'
import { MapSearchResults } from './MapSearchResults'
import { MapSheet } from './MapSheet'
import { SheetButton, SheetConfirm, SheetHeader } from './MapSheetParts'
import { MapSosSlot } from './MapSosSlot'
import { OfflineMapCard } from './OfflineMapCard'
import { PoiDestinationSheet } from './PoiDestinationSheet'
import { PoiForm } from './PoiForm'
import { PoiTourActions } from './PoiTourActions'
import type { ListedPoiType } from './PoiTypeList'
import { PoiTypeList } from './PoiTypeList'
import { SearchPlaceSheet } from './SearchPlaceSheet'
import { TourSheet } from './TourSheet'
import { TourStrip } from './TourStrip'
import { ZoneDetailsSheet } from './ZoneDetailsSheet'
import { ZONE } from './offline-zone.test-fixtures'

// Every sheet and control of the Map, in the dark theme: no color of the light
// theme left in a style or a color prop.

// « Ajouter à la tournée » reads the Tournées and the liaison; its gestures carry the error.
const mockTourFeedback: { key: string | null } = { key: null }
jest.mock('../hooks/useTourGestures', () => ({
	useTourGestures: () => ({
		advance: jest.fn(),
		addStop: jest.fn(),
		removeStop: jest.fn(),
		reorder: jest.fn(),
		feedbackKey: mockTourFeedback.key,
		busy: false,
	}),
}))
jest.mock('../hooks/useLiaison', () => ({
	useLiaisonState: () => ({ status: 'established' }),
}))
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		tour: {
			list: {
				queryOptions: () => ({ queryKey: ['tours'], queryFn: () => [], initialData: [] }),
			},
		},
	}),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let mounted: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (mounted) await act(() => mounted?.unmount())
	mounted = null
	mockTourFeedback.key = null
})

async function renderDark(tree: ReactElement) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
	await act(async () => {
		mounted = TestRenderer.create(
			withScheme(
				'dark',
				<I18nextProvider i18n={i18n}>
					<QueryClientProvider client={queryClient}>
						<View>{tree}</View>
					</QueryClientProvider>
				</I18nextProvider>,
			),
		)
	})
	return mounted as unknown as TestRenderer.ReactTestRenderer
}

async function expectDark(tree: ReactElement, { surface = true } = {}) {
	const renderer = await renderDark(tree)
	expect(lightOnlyColors(renderer.root)).toEqual([])
	if (surface) expect(paintsDarkSurface(renderer.root)).toBe(true)
	return renderer
}

const poiTypes: ListedPoiType[] = [
	'Colis',
	'Poste de secours',
	'Point d’eau',
	'Danger',
	'Rassemblement',
	'Parking',
	'Hélisurface',
	'Abri',
	'Barrage',
	'Victime',
].map((name, index) => ({
	id: `type-${index}`,
	name,
	color: index % 2 ? '#dc2626' : '#facc15',
	dangerous: index === 3,
	icon: 'MapPin',
}))

const maneuver = {
	step: { type: 1, instruction: '', name: 'Rue Vendôme', distanceMeters: 300, wayPoints: [0, 1] },
	distanceMeters: 120,
} satisfies NextManeuver

const cardProps: DestinationCardProps = {
	icon: 'Package',
	poiName: 'Colis 1',
	address: '12 rue Vendôme, Lyon',
	eyebrow: 'En route',
	distanceLabel: '1,2 km',
	etaLabel: '4 min',
	navigation: null,
	onOpen: jest.fn(),
	onStartNavigation: jest.fn(),
	onStopNavigation: jest.fn(),
}

function displayProps(state: MapDisplaySheetProps['offlineMap']['state']): MapDisplaySheetProps {
	return {
		visible: true,
		onClose: jest.fn(),
		availability: { shownStyleId: 'streets', offlineStyleId: 'streets' },
		onSelectStyle: jest.fn(),
		showMoyenLabels: true,
		onToggleMoyenLabels: jest.fn(),
		showPoiLabels: false,
		onTogglePoiLabels: jest.fn(),
		offlineMap: { state, zone: ZONE, onShowZone: jest.fn() },
	}
}

function outbox(outcome: SubmitOutcome): FieldOutboxApi {
	return {
		entries: [],
		enqueue: jest.fn(async () => true),
		cancel: jest.fn(async () => true),
		dismiss: jest.fn(async () => {}),
		retry: jest.fn(async () => {}),
		drain: jest.fn(async () => {}),
		submit: jest.fn(async () => outcome),
		registerSending: jest.fn(async () => ({ accepted: true })),
		discardSending: jest.fn(async () => {}),
		retrySending: jest.fn(async () => {}),
	}
}

const POI = {
	id: 'poi-1',
	name: 'Poste de secours',
	icon: 'Cross' as const,
	color: '#dc2626',
	lat: 45.75,
	lon: 4.85,
	address: '1 place Bellecour',
	typeName: 'Poste de secours',
	dangerous: true,
}

function poiSheet(
	props: Partial<Parameters<typeof PoiDestinationSheet>[0]> & { outcome?: SubmitOutcome },
) {
	const { outcome = { kind: 'sent' }, ...rest } = props
	return (
		<PoiDestinationSheet
			visible
			operationId="op-1"
			poi={POI}
			selfReading={null}
			assignment={null}
			selfAssign={null}
			canUnassign
			canModify
			currentTrip={null}
			onEdit={jest.fn()}
			onDelete={jest.fn()}
			onNavigate={jest.fn()}
			onClose={jest.fn()}
			outbox={outbox(outcome)}
			{...rest}
		/>
	)
}

// By testID, or by accessible label for a button without one.
async function press(renderer: TestRenderer.ReactTestRenderer, id: string) {
	const [target] = renderer.root.findAll(
		(node) =>
			(node.props.testID === id || node.props.accessibilityLabel === id) &&
			typeof node.props.onPress === 'function',
	)
	await act(async () => target.props.onPress())
}

describe('Map sheets and controls, dark theme', () => {
	it('paints the add-POI sheet, quick types and full list with dark colors only', async () => {
		await expectDark(
			<AddPoiSheet
				visible
				changingType={false}
				showAllTypes={false}
				poiTypes={poiTypes}
				onSelect={jest.fn()}
				onOpenAllTypes={jest.fn()}
				onBack={jest.fn()}
				onClose={jest.fn()}
				onHeight={jest.fn()}
			/>,
		)
		await act(() => mounted?.unmount())
		await expectDark(
			<AddPoiSheet
				visible
				changingType={false}
				showAllTypes
				poiTypes={poiTypes}
				onSelect={jest.fn()}
				onOpenAllTypes={jest.fn()}
				onBack={jest.fn()}
				onClose={jest.fn()}
				onHeight={jest.fn()}
			/>,
		)
	})

	it('paints the POI type list, empty once nothing matches', async () => {
		const renderer = await expectDark(<PoiTypeList poiTypes={poiTypes} onSelect={jest.fn()} />, {
			surface: false,
		})
		await act(async () => renderer.root.findByType(TextInput).props.onChangeText('zzz'))
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await act(() => mounted?.unmount())
		await expectDark(<AddPoiSheet {...addPoiEmpty} />)
	})

	it('paints the destination card, idle then navigating', async () => {
		await expectDark(<DestinationCard {...cardProps} />, { surface: false })
		await act(() => mounted?.unmount())
		await expectDark(<DestinationCard {...cardProps} navigation={{ maneuver }} />, {
			surface: false,
		})
	})

	it('paints the large-text destination sheet with its next turn', async () => {
		await expectDark(
			<DestinationSheet {...cardProps} status="En route · 1,2 km" navigation={{ maneuver }} />,
		)
	})

	it.each<MapDisplaySheetProps['offlineMap']['state']>([
		{ kind: 'ready', styleId: 'streets', sizeBytes: 58_000_000, downloadedAt: 0 },
		{ kind: 'downloading', styleId: 'streets', percent: 45, sizeBytes: 26_000_000 },
		{ kind: 'interrupted', styleId: 'streets', percent: 45 },
		{ kind: 'to-download', styleId: 'streets', large: true },
	])('paints the map display sheet, offline map %#', async (state) => {
		await expectDark(<MapDisplaySheet {...displayProps(state)} />)
		await act(() => mounted?.unmount())
		await expectDark(<OfflineMapCard state={state} zone={ZONE} onShowZone={jest.fn()} />, {
			surface: false,
		})
	})

	it('paints the reticle', async () => {
		await expectDark(<MapReticle point={{ x: 100, y: 100 }} />, { surface: false })
	})

	it('paints the search results, with places offline and no result', async () => {
		const entity = (kind: 'moyen' | 'poi', id: string) => ({
			item: { kind, id, name: id, lat: 45.75, lon: 4.85, icon: 'Users' as const, color: '#e0a800' },
			distanceMeters: 300,
		})
		await expectDark(
			<MapSearchResults
				view={{
					entitiesTitle: 'nearest',
					entities: [entity('moyen', 'Équipe Rhône'), entity('poi', 'Poste')],
					places: { state: 'offline' },
					noResults: true,
				}}
				maxHeight={400}
				onSelectEntity={jest.fn()}
				onChoosePlace={jest.fn()}
			/>,
		)
		await act(() => mounted?.unmount())
		await expectDark(
			<MapSearchResults
				view={{
					entitiesTitle: 'entities',
					entities: [],
					places: {
						state: 'ready',
						rows: [
							{ item: { name: 'Pont', context: 'Lyon', lat: 1, lon: 2 }, distanceMeters: 900 },
						],
					},
					noResults: false,
				}}
				maxHeight={400}
				onSelectEntity={jest.fn()}
				onChoosePlace={jest.fn()}
			/>,
		)
	})

	it('paints a map sheet with its header, every button and a confirmation', async () => {
		await expectDark(
			<MapSheet
				visible
				onClose={jest.fn()}
				header={
					<SheetHeader
						icon={<Trash2 size={22} color={mapColors.lightInk} />}
						iconColor="#dc2626"
						title="Poste de secours"
						status="En route · 1,2 km"
						detail="1 place Bellecour"
						onClose={jest.fn()}
						onMenu={jest.fn()}
					/>
				}
			>
				{(['primary', 'secondary', 'danger', 'link'] as const).map((variant) => (
					<SheetButton key={variant} label={variant} variant={variant} onPress={jest.fn()} />
				))}
				<SheetButton label="Envoi" variant="primary" submitting onPress={jest.fn()} />
				<SheetConfirm
					title="Annuler le trajet ?"
					message="Le PC sera prévenu."
					confirmLabel="Annuler le trajet"
					confirmVariant="danger"
					cancelLabel="Retour"
					feedback="Pas de réseau"
					onConfirm={jest.fn()}
					onCancel={jest.fn()}
				/>
			</MapSheet>,
		)
	})

	it.each([{ kind: 'none' }, { kind: 'sent', alertId: 'a1' }, { kind: 'queued' }] as const)(
		'paints the SOS slot, %o',
		async (view) => {
			const sos: SosApi = {
				view,
				enabled: true,
				raise: jest.fn(),
				lift: jest.fn(async () => undefined),
				liftFailed: false,
				dismissRefused: jest.fn(async () => undefined),
				liftedNotice: { shown: false, dismiss: jest.fn() },
			}
			const hold: SosHoldApi = {
				phase: { kind: 'idle' } as SosHoldApi['phase'],
				press: jest.fn(),
				release: jest.fn(),
				buttonFrame: null,
				measure: jest.fn(),
			}
			const renderer = await expectDark(<MapSosSlot sos={sos} hold={hold} />, { surface: false })
			if (view.kind === 'sent') {
				await press(renderer, 'sos-state-button')
				expect(lightOnlyColors(renderer.root)).toEqual([])
			}
		},
	)

	it('paints the trip sheet, its ⋯ menu and its confirmation', async () => {
		const renderer = await expectDark(
			poiSheet({
				assignment: { id: 'assignment-1', acknowledgedAt: null, arrivedAt: null },
				currentTrip: { poiName: 'Poste de secours', status: 'En route · 1,2 km' },
			}),
		)
		await press(renderer, 'map-sheet-menu')
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await act(() => mounted?.unmount())
		const confirming = await expectDark(
			poiSheet({ assignment: { id: 'a-1', acknowledgedAt: 'now', arrivedAt: null } }),
		)
		await press(confirming, i18n.t('field.destination.unassign'))
		expect(confirming.root.findAllByProps({ testID: 'map-sheet-confirm' }).length).toBeGreaterThan(
			0,
		)
		expect(lightOnlyColors(confirming.root)).toEqual([])
	})

	it('paints another POI with « Y aller », the Tournée error and a refused action', async () => {
		mockTourFeedback.key = 'field.tour.failed'
		const renderer = await expectDark(
			poiSheet({
				selfAssign: { assetId: 'asset-1' },
				outcome: { kind: 'gave-up', messageKey: 'field.outbox.failureRefused' } as SubmitOutcome,
			}),
		)
		await press(renderer, 'poi-go-there')
		const shown = JSON.stringify(renderer.toJSON())
		expect(shown).toContain(i18n.t('field.outbox.failureRefused'))
		expect(shown).toContain(i18n.t('field.tour.failed'))
		expect(lightOnlyColors(renderer.root)).toEqual([])
		await act(() => mounted?.unmount())
		await expectDark(<PoiTourActions operationId="op-1" poiId="poi-9" assetId="asset-1" />, {
			surface: false,
		})
	})

	it('paints the POI form with an error', async () => {
		await expectDark(
			<MapSheet visible onClose={jest.fn()}>
				<PoiForm
					title="Nouveau POI"
					poiType={{ name: 'Danger', color: '#facc15', icon: 'MapPin' }}
					name="Arbre"
					dangerous
					submitLabel="Créer"
					submitting={false}
					feedback="Pas de réseau"
					onChangeName={jest.fn()}
					onChangeDangerous={jest.fn()}
					onChangeType={jest.fn()}
					onSubmit={jest.fn()}
					onCancel={jest.fn()}
				/>
			</MapSheet>,
		)
	})

	it('paints the place sheet', async () => {
		await expectDark(
			<SearchPlaceSheet
				place={{ item: { name: 'Pont', context: 'Lyon', lat: 1, lon: 2 }, distanceMeters: 900 }}
				canCreatePoi
				onAddPoiHere={jest.fn()}
				onClose={jest.fn()}
			/>,
		)
	})

	it('paints the Tournée sheet with its current stop and an error, and its strip', async () => {
		const pois = new Map(
			['a', 'b', 'c'].map((id, index) => [
				id,
				{ id, name: `POI ${id}`, lat: 45 + index / 1000, lon: 5 },
			]),
		)
		const stops = ['b', 'c'].map((poiId, rank) => ({
			id: `s-${poiId}`,
			poiId,
			rank,
			pinned: false,
			createdByUserId: 'me' as string | null,
		}))
		const view = buildTourView({
			head: { poiId: 'a', arrivedAt: null },
			stops,
			pois,
			myUserId: 'me',
			from: { lat: 44.999, lon: 5 },
		})
		const gestures: TourGestures = {
			advance: jest.fn(),
			addStop: jest.fn(),
			removeStop: jest.fn(),
			removeHead: jest.fn(),
			reorder: jest.fn(),
			feedbackKey: 'field.tour.failed',
			busy: false,
		}
		await expectDark(
			<TourSheet
				visible
				onClose={jest.fn()}
				assetId="asset-1"
				view={view}
				stopIds={stops.map((s) => s.id)}
				headStatus="En route · 1,2 km"
				gestures={gestures}
				canReorder
				readOnly={false}
			/>,
		)
		await act(() => mounted?.unmount())
		await expectDark(<TourStrip summary="3 points · 2,4 km" onOpen={jest.fn()} />)
	})

	it('paints the Zone sheet, typed or not', async () => {
		const zone = {
			id: 'z',
			name: 'Zone interdite',
			type: 'interdite' as const,
			status: 'actif' as const,
		}
		await expectDark(
			<ZoneDetailsSheet
				visible
				zone={zone}
				zoneType={{ name: 'Zone rouge', strokeColor: '#dc2626' }}
				onClose={jest.fn()}
			/>,
		)
		await act(() => mounted?.unmount())
		await expectDark(
			<ZoneDetailsSheet
				visible
				zone={{ ...zone, type: 'information' }}
				zoneType={null}
				onClose={jest.fn()}
			/>,
		)
	})
})

const addPoiEmpty = {
	visible: true,
	changingType: true,
	showAllTypes: false,
	poiTypes: [],
	onSelect: jest.fn(),
	onOpenAllTypes: jest.fn(),
	onBack: jest.fn(),
	onClose: jest.fn(),
	onHeight: jest.fn(),
}
