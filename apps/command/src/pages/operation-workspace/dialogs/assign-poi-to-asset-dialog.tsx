import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigation } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { DestinationLabel, usePickerDestinations } from '@/hooks/use-dispatch-choices'
import { useTRPC } from '@/lib/trpc'

// The inverse of AssignAssetsToPoiDialog: the Asset is fixed, the POI list is a
// single-select (not a checklist) — a Moyen has only one active destination at a time,
// `poiAssignment.assign` already ends any prior active assignment for this assetId
// server-side, so picking a POI here is an immediate, exclusive action rather than a
// togglable checkbox.
// `assetIds` covers both the single-Moyen flow (one id) and the grouped-selection
// flow (many) — picking a POI assigns every id in the list, each ending its own
// prior active assignment server-side (poiAssignment.assign). `onAssigned` lets
// the caller clear the selection, when the selection is what was sent.
export function AssignPoiToAssetDialog({
	assetIds,
	operationId,
	onOpenChange,
	onAssigned,
}: {
	assetIds: string[]
	operationId: string
	onOpenChange: (open: boolean) => void
	onAssigned?: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const open = assetIds.length > 0
	// One search field filters the POIs and the Moyens by name.
	const [search, setSearch] = useState('')

	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }, { enabled: open }))
	// The destination picker's second section: another Asset in motion
	// instead of a fixed POI. Excludes every id already being
	// (re-)assigned here — `poiAssignment.assign` also rejects self-targeting
	// server-side, this just keeps the list from offering it in the first place.
	const { data: assets } = useQuery(
		trpc.asset.list.queryOptions({ operationId }, { enabled: open }),
	)
	const shown = usePickerDestinations(operationId, { pois, assets, sentAssetIds: assetIds, search })

	const assign = useMutation(trpc.poiAssignment.assign.mutationOptions())
	const [isAssigning, setIsAssigning] = useState(false)

	async function handleAssign(destination: { poiId: string } | { targetAssetId: string }) {
		setIsAssigning(true)
		try {
			await Promise.all(assetIds.map((assetId) => assign.mutateAsync({ ...destination, assetId })))
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listForPoi.queryKey() })
			queryClient.invalidateQueries({ queryKey: trpc.poiAssignment.listActive.queryKey() })
			setSearch('')
			onOpenChange(false)
			onAssigned?.()
		} finally {
			setIsAssigning(false)
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) setSearch('')
				onOpenChange(next)
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('assets.assignPoiTitle')}</DialogTitle>
				</DialogHeader>
				<Input
					type="search"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					placeholder={t('workspace.equipes.poiPickerSearch')}
					aria-label={t('workspace.equipes.poiPickerSearch')}
				/>
				<div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
					{!shown.searching && (pois ?? []).length === 0 && (
						<p className="text-sm text-muted-foreground">{t('workspace.poi.empty')}</p>
					)}
					{shown.noMatch && (
						<p className="text-sm text-muted-foreground">
							{t('workspace.equipes.poiPickerNoMatch')}
						</p>
					)}
					{shown.pois.map(({ item: poi, details }) => (
						<button
							key={poi.id}
							type="button"
							className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
							disabled={!open || isAssigning}
							onClick={() => handleAssign({ poiId: poi.id })}
						>
							<DestinationLabel name={poi.name} details={details} />
						</button>
					))}
					{shown.assets.length > 0 && (
						<>
							<p className="mt-2 px-2 text-xs font-medium text-muted-foreground">
								{t('assets.assignOtherAssetSection')}
							</p>
							{shown.assets.map(({ item: asset, details }) => (
								<button
									key={asset.id}
									type="button"
									className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
									disabled={!open || isAssigning}
									onClick={() => handleAssign({ targetAssetId: asset.id })}
								>
									<Navigation className="size-3.5 shrink-0 text-muted-foreground" />
									<DestinationLabel name={asset.name} details={details} />
								</button>
							))}
						</>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
