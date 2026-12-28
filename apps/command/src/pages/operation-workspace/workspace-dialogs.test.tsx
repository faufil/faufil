import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const assignProps: { onAssigned?: () => void } = {}
vi.mock('./dialogs', () => ({
	AssignPoiToAssetDialog: (props: { onAssigned?: () => void }) => {
		assignProps.onAssigned = props.onAssigned
		return null
	},
	AssignAssetsToPoiDialog: () => null,
	DeleteAssetDialog: () => null,
	DeleteAssetsDialog: () => null,
	DeletePoiDialog: () => null,
	EditAssetDialog: () => null,
	EditPoiDialog: () => null,
}))
vi.mock('./zone-dialogs', () => ({ DeleteZoneDialog: () => null, EditZoneDialog: () => null }))

const { WorkspaceDialogs } = await import('./workspace-dialogs')

function assign(sent: string[], selected: string[]) {
	const onAssetSelectionCleared = vi.fn()
	render(
		<WorkspaceDialogs
			operationId="op-1"
			state={{ assigningPoiToAssetIds: sent } as never}
			onClose={{} as never}
			poiTypes={[]}
			assets={[]}
			teams={[]}
			statuses={[]}
			assetTypes={[]}
			zoneTypes={[]}
			selectedAssetIds={new Set(selected)}
			onAssetSelectionCleared={onAssetSelectionCleared}
		/>,
	)
	assignProps.onAssigned?.()
	return onAssetSelectionCleared
}

// The selection is only emptied when it is what was just sent.
describe('WorkspaceDialogs, sending to a POI', () => {
	it('keeps the selection when another Moyen was sent from its own menu', () => {
		expect(assign(['c'], ['a', 'b'])).not.toHaveBeenCalled()
		expect(assign(['c'], ['a', 'b', 'c'])).not.toHaveBeenCalled()
	})

	it('empties the selection once it has been sent', () => {
		expect(assign(['b', 'a'], ['a', 'b'])).toHaveBeenCalledTimes(1)
	})
})
