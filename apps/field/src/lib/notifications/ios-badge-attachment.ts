import { MainBundlePath, TemporaryDirectoryPath, copyFile } from '@dr.pogodin/react-native-fs'
import type { NotificationFamily } from '@faufil/domain'

import { Platform } from 'react-native'

import { type BadgeHint, badgeResource } from './notification-badge'

let copies = 0

// On iPhone the family badge is the notification's thumbnail (`attachments`), the PNGs
// generate-notification-assets.mjs puts in the app bundle. iOS moves an attachment's file into
// its own store, which a read-only bundle file refuses: each notification gets a fresh copy in
// the temporary folder. A Message shows its author on the left instead, so no badge.
// Undefined off iOS or when the copy fails: the notification is shown without a thumbnail.
export async function iosBadgeAttachment(
	family: NotificationFamily,
	hint: BadgeHint = {},
): Promise<string | undefined> {
	if (Platform.OS !== 'ios' || family === 'message') return undefined
	const name = badgeResource(family, hint)
	copies += 1
	const target = `${TemporaryDirectoryPath}/${name}-${Date.now()}-${copies}.png`
	try {
		await copyFile(`${MainBundlePath}/${name}.png`, target)
		return target
	} catch {
		return undefined
	}
}
