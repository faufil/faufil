import { useTranslation } from 'react-i18next'

import type { AddPeopleTrigger } from '../add-people/add-people-button'
import { type AssetRowContext, assetRowProps } from '../asset-row-props'
import type { AssetRow } from '../dialogs'
import type { useEquipesFilter } from '../use-equipes-filter'
import type { useFilterZone } from '../use-filter-zone'
import type { OperationWorkspaceValue } from '../workspace-context'
import { PhoneAssetRow } from './phone-asset-row'
import { PhoneEquipesList, type PhoneEquipesListProps } from './phone-equipes-list'
import { useWorkspaceLayout } from './phone-layout'

/** What the workspace gives Pilotage on a phone (operation-tabs.tsx). */
export interface PhonePilotage {
	selecting: boolean
	onStartSelecting: (() => void) | null
	onFinishSelecting: () => void
	onEdit: () => void // the panel goes to the high height
}

/** From the workspace: selecting is for the grouped actions, which an Observateur has none of. */
export function phonePilotage(ws: OperationWorkspaceValue): PhonePilotage {
	const canSelect = ws.canManageOps && !ws.isReadOnlyViewer
	return {
		selecting: ws.phoneSelection.selecting,
		onStartSelecting: canSelect ? ws.phoneSelection.start : null,
		onFinishSelecting: ws.phoneSelection.finish,
		onEdit: () => ws.phoneSheet.setSheetHeight('high'),
	}
}

const NO_DRAG: never[] = []

/** On a phone: its own list outside edit mode, and no drag and drop at all. */
export function usePhonePilotageLayout(editMode: boolean) {
	const phone = useWorkspaceLayout() === 'phone'
	return { phoneList: phone && !editMode, sensors: phone ? NO_DRAG : undefined }
}

// The phone's list, wired from the panel's own state (equipes-panel.tsx).
export function PhonePilotageBody({
	phone,
	equipesFilter,
	filterZone,
	addPeople,
	canManage,
	onStartEdit,
	rowContext,
	isPanelEmpty,
	...list
}: Pick<
	PhoneEquipesListProps,
	| 'teams'
	| 'assetsByTeam'
	| 'unassignedAssets'
	| 'assets'
	| 'statuses'
	| 'selectedAssetIds'
	| 'onToggleSelect'
> & {
	phone: PhonePilotage | undefined
	equipesFilter: ReturnType<typeof useEquipesFilter>
	filterZone: ReturnType<typeof useFilterZone>
	addPeople: AddPeopleTrigger | null
	canManage: boolean
	onStartEdit: () => void
	rowContext: AssetRowContext
	isPanelEmpty: boolean
}) {
	const { t } = useTranslation()
	const selecting = phone?.selecting ?? false
	const renderAssetRow = (asset: AssetRow) => (
		<PhoneAssetRow key={asset.id} selecting={selecting} {...assetRowProps(asset, rowContext)} />
	)
	return (
		<PhoneEquipesList
			{...list}
			selecting={selecting}
			onStartSelecting={phone?.onStartSelecting ?? null}
			onFinishSelecting={() => phone?.onFinishSelecting()}
			filter={{
				chips: equipesFilter.chips,
				activeStatusIds: equipesFilter.filter.statusIds,
				query: equipesFilter.filter.query,
				onToggleStatus: equipesFilter.toggleStatus,
				onQueryChange: equipesFilter.setQuery,
				searchOpen: filterZone.open,
				onToggleSearch: filterZone.onToggle,
				hiddenCount: equipesFilter.filterActive ? equipesFilter.filteredOut.size : 0,
				onShowAll: equipesFilter.clear,
			}}
			addPeople={addPeople}
			onEdit={
				canManage
					? () => {
							onStartEdit()
							phone?.onEdit()
						}
					: null
			}
			renderAssetRow={renderAssetRow}
			empty={isPanelEmpty ? <p className="p-4 text-muted-foreground">{t('teams.empty')}</p> : null}
		/>
	)
}
