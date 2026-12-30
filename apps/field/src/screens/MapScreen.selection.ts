import type { AssetDetail } from '../components/AssetDetailSheet'
import { canModifyPoi } from '../lib/poi-permissions'
import type { MapScreenData } from './MapScreen.data'

type Moyen = NonNullable<MapScreenData['moyens']>[number]
type RosterRow = NonNullable<MapScreenData['roster']>[number]

// The tapped Moyen's detail: name + last-send from the moyens projection,
// crew + status from the roster (crossed by assetId). A z.date() output arrives
// as an ISO string without a superjson transformer, so re-wrap lastCapturedAt.
function buildAssetDetail(moyen: Moyen | undefined, crew: RosterRow[]): AssetDetail | null {
	if (!moyen) return null
	return {
		name: moyen.assetName,
		status: {
			label: crew[0]?.statusLabel ?? null,
			code: crew[0]?.statusCode ?? moyen.statusCode ?? null,
			color: moyen.color,
		},
		crew: crew.map((row) => ({ userName: row.userName, userImage: row.userImage })),
		lastCapturedAt: new Date(moyen.lastCapturedAt),
		lat: moyen.lat,
		lon: moyen.lon,
	}
}

interface SelectionIds {
	selectedPoiId: string | null
	selectedAssetId: string | null
	selectedZoneId: string | null
	createdPoiId: string | null
	editingPoiId: string | null
	deletingPoiId: string | null
}

function selectPoiSheet(data: MapScreenData, selectedPoiId: string | null) {
	const selectedPoi = data.poisWithCoords.find((poi) => poi.id === selectedPoiId)
	const selectedPoiType = selectedPoi ? data.poiTypeById.get(selectedPoi.poiTypeId) : undefined
	const poi =
		selectedPoi && selectedPoiType
			? {
					id: selectedPoi.id,
					name: selectedPoi.name,
					icon: selectedPoiType.icon,
					color: selectedPoiType.color,
					lat: selectedPoi.lat,
					lon: selectedPoi.lon,
					address: selectedPoi.address,
					typeName: selectedPoiType.name,
					dangerous: selectedPoi.dangerous,
				}
			: null
	const { myDestination, myCurrentAssignment } = data
	return {
		selectedPoi,
		poi,
		assignment:
			myDestination && myDestination.poiId === selectedPoiId
				? {
						id: myDestination.id,
						acknowledgedAt: myDestination.acknowledgedAt,
						arrivedAt: myDestination.arrivedAt,
					}
				: null,
		selfAssign:
			data.canSelfAssignPoi && myCurrentAssignment
				? { assetId: myCurrentAssignment.assetId }
				: null,
		// Gate the sheet's edit/delete on the same rule the server enforces, so
		// no action is ever shown that would come back as a 403.
		canModifySelectedPoi: canModifyPoi({
			myRole: data.myRole,
			currentUserId: data.currentUserId,
			poiCreatedByUserId: selectedPoi?.createdByUserId ?? null,
		}),
	}
}

function findPoi(data: MapScreenData, id: string | null) {
	return (data.pois ?? []).find((poi) => poi.id === id) ?? null
}

// What every open sheet shows, resolved from the ids useMapSheets keeps.
export function selectMapSelection(data: MapScreenData, ids: SelectionIds) {
	const selectedAssetMoyen = (data.moyens ?? []).find(
		(moyen) => moyen.assetId === ids.selectedAssetId,
	)
	const selectedAssetCrew = (data.roster ?? []).filter((row) => row.assetId === ids.selectedAssetId)
	const selectedZone = data.activeZones.find((zone) => zone.id === ids.selectedZoneId) ?? null
	return {
		...selectPoiSheet(data, ids.selectedPoiId),
		selectedAssetMoyen,
		selectedAssetDetail: buildAssetDetail(selectedAssetMoyen, selectedAssetCrew),
		selectedZone,
		selectedZoneType: selectedZone
			? (data.zoneTypeById.get(selectedZone.zoneTypeId) ?? null)
			: null,
		createdOrEditingPoi: findPoi(data, ids.createdPoiId) ?? findPoi(data, ids.editingPoiId),
		deletingPoi: findPoi(data, ids.deletingPoiId),
	}
}
