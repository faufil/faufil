import { layerNameSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { LayerImageApiError, uploadLayerImage } from '@/lib/layer-image-api'
import { placementCorners } from '@/lib/layer-tree/image-placement'
import type { WireLayer } from '@/lib/layer-tree/types'
import { useTRPC } from '@/lib/trpc'

import { PhonePlacementLater } from '../phone/phone-placement-later'
import type { ImagePlacementDraft, useImagePlacement } from '../use-image-placement'

const PREFIX = 'workspace.layersPanel.imagePlacement'

function errorCodeOf(error: unknown): string {
	return error instanceof LayerImageApiError ? error.code : 'unknown'
}

// Sends the placement: the file and its corners for a new image, the rest for one on the server.
function useSavePlacement(operationId: string) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const placeImage = useMutation(trpc.layer.placeImage.mutationOptions())
	const move = useMutation(trpc.layer.move.mutationOptions())
	return async (draft: ImagePlacementDraft, savedParentId: string | null) => {
		if (!draft.placement) return
		const corners = placementCorners(draft.placement)
		const name = draft.name.trim()
		if (draft.file) {
			const fields = { operationId, name, parentLayerId: draft.parentLayerId }
			await uploadLayerImage({ ...fields, corners, opacity: draft.opacity }, draft.file)
		} else if (draft.sourceId) {
			await placeImage.mutateAsync({ id: draft.sourceId, corners, name, opacity: draft.opacity })
			if (draft.parentLayerId !== savedParentId) {
				const target = { parentLayerId: draft.parentLayerId }
				await move.mutateAsync({ kind: 'source', id: draft.sourceId, ...target })
			}
		}
		await queryClient.invalidateQueries({ queryKey: trpc.layer.tree.queryKey({ operationId }) })
	}
}

interface ImagePlacementPanelProps {
	operationId: string
	session: ReturnType<typeof useImagePlacement>
	tree: { layers: WireLayer[] } | undefined
}

// The Calques tab while an image is placed (mockup 8): opacity, name and
// Calque here, the image and its handles on the map. A new draft starts a fresh form.
export function ImagePlacementPanel(props: ImagePlacementPanelProps) {
	const draft = props.session.draft
	if (!draft) return null
	return <PlacementForm key={draft.sourceId ?? draft.imageUrl} {...props} />
}

function PlacementForm({ operationId, session, tree }: ImagePlacementPanelProps) {
	const layers = tree?.layers ?? []
	const { t } = useTranslation()
	const save = useSavePlacement(operationId)
	const [savedParentId] = useState(session.draft?.parentLayerId ?? null)
	const [saving, setSaving] = useState(false)
	const draft = session.draft
	if (!draft) return null

	async function validate(current: ImagePlacementDraft) {
		setSaving(true)
		try {
			await save(current, savedParentId)
			toast.success(t(`${PREFIX}.done`, { name: current.name.trim() }))
			session.close()
		} catch (error) {
			toast.error(t(`${PREFIX}.errors.${errorCodeOf(error)}`))
		} finally {
			setSaving(false)
		}
	}

	return (
		<div
			className="absolute inset-0 z-10 flex flex-col bg-background"
			data-testid="image-placement-panel"
		>
			<div className="flex flex-col gap-1 border-b px-4 py-3">
				<button
					type="button"
					onClick={session.close}
					className="flex w-fit items-center gap-1 text-xs text-primary hover:underline"
				>
					<ArrowLeft className="size-3.5" />
					{t(`${PREFIX}.back`)}
				</button>
				<h2 className="flex items-center gap-2 text-sm font-semibold">
					<ImageIcon className="size-4" />
					{t(`${PREFIX}.title`)}
				</h2>
				<p className="text-xs text-muted-foreground">
					{t(`${PREFIX}.subtitle`, {
						file: draft.fileName,
						width: draft.pixelWidth,
						height: draft.pixelHeight,
					})}
				</p>
			</div>

			<div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
				{draft.file && <PhonePlacementLater saving={saving} onSave={() => void validate(draft)} />}
				<div className="flex flex-col gap-2">
					<Label>{t(`${PREFIX}.opacity`, { value: draft.opacity })}</Label>
					<Slider
						min={10}
						max={100}
						step={5}
						aria-label={t(`${PREFIX}.opacity`, { value: draft.opacity })}
						value={[draft.opacity]}
						onValueChange={([value]) => session.update({ opacity: value })}
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="image-placement-name">{t(`${PREFIX}.name`)}</Label>
					<Input
						id="image-placement-name"
						value={draft.name}
						maxLength={layerNameSchema.maxLength ?? undefined}
						onChange={(event) => session.update({ name: event.target.value })}
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="image-placement-parent">{t(`${PREFIX}.parent`)}</Label>
					<Select
						id="image-placement-parent"
						value={draft.parentLayerId ?? ''}
						onChange={(event) => session.update({ parentLayerId: event.target.value || null })}
					>
						<option value="">{t(`${PREFIX}.root`)}</option>
						{layers.map((layer) => (
							<option key={layer.id} value={layer.id}>
								{layer.name}
							</option>
						))}
					</Select>
				</div>
			</div>

			<div className="flex justify-end gap-2 border-t px-4 py-3">
				<Button type="button" variant="outline" disabled={saving} onClick={session.reset}>
					{t(`${PREFIX}.reset`)}
				</Button>
				<Button
					type="button"
					disabled={saving || !draft.placement || draft.name.trim() === ''}
					onClick={() => void validate(draft)}
				>
					{t(`${PREFIX}.validate`)}
				</Button>
			</div>
		</div>
	)
}
