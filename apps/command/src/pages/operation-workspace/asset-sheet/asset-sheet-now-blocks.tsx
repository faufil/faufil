import { useTranslation } from 'react-i18next'

import { formatClockTime } from '@/lib/operation-planned-end'
import { SheetSection } from './asset-sheet-parts'
import type { AssetSheetNowData } from './asset-sheet-types'

export { AssetSheetLastTrip } from './asset-sheet-last-trip'

// « Dernier message » of a Moyen's sheet.

export function AssetSheetLastMessage({
	message,
	onReply,
}: {
	message: AssetSheetNowData['lastMessage']
	onReply: (() => void) | null
}) {
	const { t, i18n } = useTranslation()
	if (!message) return null
	const time = formatClockTime(message.at, i18n.language)
	return (
		<SheetSection
			title={t('workspace.assetSheet.lastMessage')}
			action={onReply ? { label: t('workspace.assetSheet.reply'), onClick: onReply } : null}
		>
			<p className="text-sm whitespace-pre-line">{message.text}</p>
			<p className="mt-1 text-xs text-muted-foreground">
				{message.authorName
					? t('workspace.assetSheet.messageBy', { name: message.authorName, time })
					: time}
			</p>
		</SheetSection>
	)
}
