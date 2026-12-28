import type { RouterOutputs } from '@/lib/trpc'

import { type AssetRowContext, assetRowProps } from '../asset-row-props'
import type { AssignPickerHandler } from '../assign-picker'
import type { AssetRow } from '../dialogs'
import { AssetSheet, type AssetSheetProps } from './asset-sheet'
import { PersonSheet } from './person-sheet'
import type { AssetSheetRoute } from './use-asset-sheet-route'

type ActivePoiAssignmentRow = RouterOutputs['poiAssignment']['listActive'][number]

// How Pilotage mounts the sheet over its list, when one is open. A person's
// sheet covers the Moyen's, which stays mounted under it (its map fading, its queries).
export function AssetSheetLayer({
	asset,
	sheet,
	rowContext,
	activeAssignmentByAsset,
	changeAssetFor,
	...props
}: Omit<AssetSheetProps, 'rowProps' | 'activeAssignment' | 'onClose'> & {
	asset: AssetRow | undefined
	sheet: AssetSheetRoute | undefined
	rowContext: AssetRowContext
	activeAssignmentByAsset: Map<string, ActivePoiAssignmentRow>
	changeAssetFor: (userId: string) => AssignPickerHandler | null
}) {
	if (!asset || !sheet) return null
	const rowProps = assetRowProps(asset, rowContext)
	const personId = sheet.personId
	return (
		<>
			<div inert={!!personId}>
				<AssetSheet
					{...props}
					rowProps={rowProps}
					activeAssignment={activeAssignmentByAsset.get(asset.id)}
					onClose={sheet.onClose}
				/>
			</div>
			{personId && (
				<PersonSheet
					key={personId}
					operationId={props.operationId}
					userId={personId}
					rowProps={rowProps}
					assets={props.assets}
					onOpenAsset={(assetId) => sheet.onOpen(assetId)}
					onLeave={sheet.onLeavePerson}
					changeAsset={changeAssetFor(personId)}
				/>
			)}
		</>
	)
}

// While a sheet is open, the list no longer says which Moyens the map fades: the sheet does.
export function listFilterPublisher<T>(
	sheetAsset: AssetRow | undefined,
	publish: T,
): T | undefined {
	return sheetAsset ? undefined : publish
}
