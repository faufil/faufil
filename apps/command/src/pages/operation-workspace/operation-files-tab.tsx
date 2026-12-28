import { getRouteApi, useNavigate } from '@tanstack/react-router'

import type { FilesSearch } from './files-tab-helpers'
import { useFilesPanel } from './phone/phone-files-panel'
import { useOperationWorkspace } from './workspace-context'

const routeApi = getRouteApi('/app-layout/operations/$operationId/operation-map-layout/files')

// The Fichiers tab route: its filters are search params, so the camera stays put.
export function OperationFilesTab() {
	const ws = useOperationWorkspace()
	const Panel = useFilesPanel() // A phone has its own
	const search = routeApi.useSearch()
	const navigate = useNavigate()

	function onSearchChange(patch: Partial<FilesSearch>) {
		navigate({
			to: '/operations/$operationId/files',
			params: { operationId: ws.operationId },
			search: (prev) => ({ ...prev, ...patch }),
			replace: true,
		})
	}

	return (
		<Panel
			operationId={ws.operationId}
			assets={ws.assets ?? []}
			search={search}
			onSearchChange={onSearchChange}
			canRemove={ws.isOperationAdmin}
			onOpenMessage={ws.openMessageThread}
		/>
	)
}
