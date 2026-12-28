import { useMutation, useQueryClient } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

interface TypeOption {
	id: string
	name: string
}

interface ConvertFeatureDialogProps {
	operationId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	featureId: string
	featureName: string
	layerName: string
	// A point becomes a POI, a polygon a Zone.
	target: 'poi' | 'zone'
	types: TypeOption[]
	// The POI or Zone just created: the map frames it so the user sees where it went.
	onConverted: (result: { kind: 'poi' | 'zone'; id: string }) => void
}

// Maquette 3 — « Convertir en Zone » / « Convertir en POI ». The Objet leaves its
// Calque, so the dialog says it cannot be undone from the Zone.
export function ConvertFeatureDialog({
	operationId,
	open,
	onOpenChange,
	featureId,
	featureName,
	layerName,
	target,
	types,
	onConverted,
}: ConvertFeatureDialogProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [typeId, setTypeId] = useState('')
	const convert = useMutation(
		trpc.layer.convertFeature.mutationOptions({
			onSuccess: (result) => {
				onOpenChange(false)
				onConverted(result)
			},
			onError: () => toast.error(t('workspace.layerFeature.convert.error')),
			onSettled: () => {
				void queryClient.invalidateQueries({ queryKey: trpc.layer.tree.queryKey({ operationId }) })
				void queryClient.invalidateQueries({ queryKey: trpc.poi.list.queryKey({ operationId }) })
				void queryClient.invalidateQueries({ queryKey: trpc.zone.list.queryKey({ operationId }) })
			},
		}),
	)

	// Preselect the only Type, or the first one.
	useEffect(() => {
		if (open)
			setTypeId((current) =>
				types.some((type) => type.id === current) ? current : (types[0]?.id ?? ''),
			)
	}, [open, types])

	const label = t(`workspace.layerFeature.convert.${target}`)
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('workspace.layerFeature.convert.title', { target: label })}</DialogTitle>
					<DialogDescription>
						{t(`workspace.layerFeature.convert.description.${target}`, { name: featureName })}
					</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="convert-feature-type">
						{t(`workspace.layerFeature.convert.typeLabel.${target}`)}
					</Label>
					<Select
						id="convert-feature-type"
						value={typeId}
						onChange={(event) => setTypeId(event.target.value)}
					>
						{types.map((type) => (
							<option key={type.id} value={type.id}>
								{type.name}
							</option>
						))}
					</Select>
				</div>
				<Alert variant="warning" className="flex items-start gap-2 px-3 py-2">
					<TriangleAlert className="mt-0.5 size-4 shrink-0" />
					{t('workspace.layerFeature.convert.warning', { layer: layerName, target: label })}
				</Alert>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						{t('workspace.layerFeature.convert.cancel')}
					</Button>
					<Button
						type="button"
						disabled={!typeId || convert.isPending}
						onClick={() =>
							convert.mutate({
								id: featureId,
								...(target === 'poi' ? { poiTypeId: typeId } : { zoneTypeId: typeId }),
							})
						}
					>
						{t('workspace.layerFeature.convert.confirm')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
