import { MAX_MESSAGE_ATTACHMENT_BYTES } from '@faufil/domain'
import {
	errorCodes,
	isErrorWithCode,
	keepLocalCopy,
	pick,
	types,
} from '@react-native-documents/picker'
import {
	type ImageLibraryOptions,
	type ImagePickerResponse,
	launchCamera,
	launchImageLibrary,
} from 'react-native-image-picker'

import type { PickedFile } from './composer-files'

// The three ways to pick a file. The photo is reduced on the phone: 2048 px on its
// longest side by default (1024 for a profile photo), JPEG. `compatible` turns an
// iPhone's HEIC into JPEG. Android uses the phone's own camera app: no CAMERA permission.

export type PickOutcome =
	| { kind: 'picked'; files: PickedFile[] }
	| { kind: 'cancelled' }
	| { kind: 'camera-denied' }
	| { kind: 'failed' }

const PHOTO_OPTIONS: ImageLibraryOptions = {
	mediaType: 'photo',
	maxWidth: 2048,
	maxHeight: 2048,
	quality: 0.8,
	includeExtra: false,
	assetRepresentationMode: 'compatible',
}

function fromImagePicker(response: ImagePickerResponse): PickOutcome {
	if (response.didCancel) return { kind: 'cancelled' }
	if (response.errorCode === 'permission') return { kind: 'camera-denied' }
	if (response.errorCode) return { kind: 'failed' }
	const files: PickedFile[] = []
	for (const asset of response.assets ?? []) {
		if (!asset.uri) continue
		files.push({
			uri: asset.uri,
			mimeType: asset.type ?? 'image/jpeg',
			name: asset.fileName ?? 'photo.jpg',
			size: asset.fileSize ?? 0,
		})
	}
	return files.length > 0 ? { kind: 'picked', files } : { kind: 'cancelled' }
}

const sized = (side: number) => ({ ...PHOTO_OPTIONS, maxWidth: side, maxHeight: side })
export async function takePhoto(side = 2048): Promise<PickOutcome> {
	return fromImagePicker(await launchCamera({ ...sized(side), saveToPhotos: false }))
}
export async function choosePhotos(limit: number, side = 2048): Promise<PickOutcome> {
	return fromImagePicker(await launchImageLibrary({ ...sized(side), selectionLimit: limit }))
}

// A PDF goes as it is. One over 10 MB is not copied: it comes back with its size, and the
// composer refuses it with that reason.
export async function choosePdf(): Promise<PickOutcome> {
	try {
		const [file] = await pick({ type: [types.pdf] })
		const name = file.name ?? 'document.pdf'
		const size = file.size ?? 0
		const picked = { uri: file.uri, mimeType: 'application/pdf', name, size }
		if (size > MAX_MESSAGE_ATTACHMENT_BYTES) return { kind: 'picked', files: [picked] }
		const [copy] = await keepLocalCopy({
			files: [{ uri: file.uri, fileName: name }],
			destination: 'cachesDirectory',
		})
		if (copy.status !== 'success') return { kind: 'failed' }
		return { kind: 'picked', files: [{ ...picked, uri: copy.localUri }] }
	} catch (error) {
		if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
			return { kind: 'cancelled' }
		}
		return { kind: 'failed' }
	}
}
