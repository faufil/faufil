import { Camera, FileText, Image as ImageIcon, MapPin } from 'lucide-react-native'

import type { PickKind } from '../hooks/useComposerFiles'

// What the composer's attach button offers: files, then the one place a message carries.
export type AttachKind = PickKind | 'location'
const CHOICES: ReadonlyArray<{ kind: AttachKind; labelKey: string; Icon: typeof Camera }> = [
	{ kind: 'camera', labelKey: 'field.messages.files.takePhoto', Icon: Camera },
	{ kind: 'photos', labelKey: 'field.messages.files.choosePhoto', Icon: ImageIcon },
	{ kind: 'pdf', labelKey: 'field.messages.files.choosePdf', Icon: FileText },
	{ kind: 'location', labelKey: 'field.messages.place.attach', Icon: MapPin },
]

// With the files already at their limit, only the place is left to attach.
export function attachChoices(filesFull: boolean) {
	return CHOICES.filter(({ kind }) => kind === 'location' || !filesFull)
}
