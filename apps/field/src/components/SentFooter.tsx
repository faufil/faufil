import { useTranslation } from 'react-i18next'

import { sentWithoutKey } from '../lib/attachment-no-room'
import { useMissingFiles } from '../lib/sent-without-files'
import { fontSize, themedStyles } from '../theme'
import { MessageTime } from './MessageTime'
import { Text } from './Text'

interface Props {
	messageId: string
	// The last bubble of its group only. With its writing time when known.
	time: { receivedAt: Date; writtenAt?: Date | null } | null
	language: string
}

// « Envoyé » under a confirmed self bubble, or « Envoyé sans la photo » when files stayed behind.
export function SentFooter({ messageId, time, language }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const kinds = useMissingFiles(messageId)
	const label = kinds?.length
		? t(sentWithoutKey(kinds), { count: kinds.length })
		: t('field.messages.status.sent')
	if (!time) return <Text style={styles.footer}>{label}</Text>
	return <MessageTime label={label} {...time} language={language} style={styles.footer} />
}

const useStyles = themedStyles((colors) => ({
	footer: { fontSize: fontSize.xs, color: colors.mutedForeground, alignSelf: 'flex-end' },
}))
