import { useCallback, useEffect, useState } from 'react'

import { baseName } from '@/lib/layer-import-plan'
import { type ImagePlacement, placementFromCorners } from '@/lib/layer-tree/image-placement'

// An Image calée being placed: what the Calques tab's
// form edits and the map draws with its handles. Lives in the layer workspace
// so both sides read one state.
export interface ImagePlacementDraft {
	// null for a new image, not on the server until « Valider le calage ».
	sourceId: string | null
	file: File | null
	// The draft's own object URL, of the dropped file or of the image fetched from the server.
	imageUrl: string
	fileName: string
	pixelWidth: number
	pixelHeight: number
	// null until the map has centred a new image in its view.
	placement: ImagePlacement | null
	// What « Recommencer » goes back to: the saved corners, or the centre of the view.
	saved: ImagePlacement | null
	opacity: number
	name: string
	parentLayerId: string | null
}

type DraftFields = Omit<ImagePlacementDraft, 'imageUrl' | 'pixelWidth' | 'pixelHeight'>

export interface ExistingImage {
	id: string
	name: string
	sourceLabel: string
	layerId: string | null
	defaultOpacity: number
	imageCorners: [number, number][] | null
}

// A placed image starts half transparent, so roads and banks show through it.
const PLACING_OPACITY = 55

function pixelSize(url: string): Promise<{ width: number; height: number }> {
	return new Promise((resolve, reject) => {
		const image = new Image()
		image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
		image.onerror = () => reject(new Error('image'))
		image.src = url
	})
}

export function useImagePlacement() {
	const [draft, setDraft] = useState<ImagePlacementDraft | null>(null)

	// The draft owns its object URL, of the dropped file or of the server's image.
	const imageUrl = draft?.imageUrl ?? null
	useEffect(() => {
		if (!imageUrl) return
		return () => URL.revokeObjectURL(imageUrl)
	}, [imageUrl])

	const open = useCallback(async (image: Blob, fields: DraftFields) => {
		const url = URL.createObjectURL(image)
		try {
			const { width, height } = await pixelSize(url)
			setDraft({ ...fields, imageUrl: url, pixelWidth: width, pixelHeight: height })
		} catch (error) {
			URL.revokeObjectURL(url)
			throw error
		}
	}, [])

	const startNew = useCallback(
		(file: File, parentLayerId: string | null) =>
			open(file, {
				sourceId: null,
				file,
				fileName: file.name,
				placement: null,
				saved: null,
				opacity: PLACING_OPACITY,
				name: baseName(file.name),
				parentLayerId,
			}),
		[open],
	)

	const startExisting = useCallback(
		(source: ExistingImage, image: Blob) => {
			const saved = source.imageCorners ? placementFromCorners(source.imageCorners) : null
			return open(image, {
				sourceId: source.id,
				file: null,
				fileName: source.sourceLabel,
				placement: saved,
				saved,
				opacity: source.defaultOpacity,
				name: source.name,
				parentLayerId: source.layerId,
			})
		},
		[open],
	)

	const update = useCallback((change: Partial<ImagePlacementDraft>) => {
		setDraft((current) => (current ? { ...current, ...change } : current))
	}, [])

	const reset = useCallback(() => {
		setDraft((current) => (current ? { ...current, placement: current.saved } : current))
	}, [])

	return {
		draft,
		startNew,
		startExisting,
		update,
		reset,
		close: useCallback(() => setDraft(null), []),
	}
}
