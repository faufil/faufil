import { MAX_MESSAGE_ATTACHMENTS } from '@faufil/domain'
import { useCallback, useState } from 'react'

import { type PickOutcome, choosePdf, choosePhotos, takePhoto } from '../lib/attachment-pickers'
import { type DraftFile, type RefusedFile, addPickedFiles } from '../lib/composer-files'

export type PickKind = 'camera' | 'photos' | 'pdf'

export interface ComposerFiles {
	files: DraftFile[]
	refused: RefusedFile[]
	cameraDenied: boolean
	pick: (kind: PickKind) => Promise<void>
	remove: (id: string) => void
	clear: () => void
}

// The files of the message being written, and what was refused, with its reason.
export function useComposerFiles(): ComposerFiles {
	const [files, setFiles] = useState<DraftFile[]>([])
	const [refused, setRefused] = useState<RefusedFile[]>([])
	const [cameraDenied, setCameraDenied] = useState(false)

	const pick = useCallback(
		async (kind: PickKind) => {
			const room = Math.max(1, MAX_MESSAGE_ATTACHMENTS - files.length)
			let outcome: PickOutcome
			if (kind === 'camera') outcome = await takePhoto()
			else if (kind === 'photos') outcome = await choosePhotos(room)
			else outcome = await choosePdf()
			setCameraDenied(outcome.kind === 'camera-denied')
			if (outcome.kind !== 'picked') return
			const added = addPickedFiles(files, outcome.files)
			setFiles(added.files)
			setRefused(added.refused)
		},
		[files],
	)

	const remove = useCallback((id: string) => {
		setFiles((current) => current.filter((file) => file.id !== id))
	}, [])

	const clear = useCallback(() => {
		setFiles([])
		setRefused([])
		setCameraDenied(false)
	}, [])

	return { files, refused, cameraDenied, pick, remove, clear }
}
