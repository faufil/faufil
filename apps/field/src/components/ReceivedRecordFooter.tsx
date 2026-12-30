import { useTranslation } from 'react-i18next'

import type { TimelineMessage } from '../lib/message-timeline'
import { fontSize, themedStyles } from '../theme'
import { Text } from './Text'

// Under a teammate's message this phone received by SMS or beacon: how it came, and
// « Non vérifié » once the server refused it.
export function ReceivedRecordFooter({
	received,
}: {
	received: NonNullable<TimelineMessage['received']>
}) {
	const { t } = useTranslation()
	const styles = useStyles()
	return (
		<Text style={received.unverified ? styles.unverified : styles.footer}>
			{t(`field.receivedRecords.receivedBy.${received.channel}`)}
			{received.unverified ? ` · ${t('field.receivedRecords.unverified')}` : ''}
		</Text>
	)
}

const useStyles = themedStyles((colors) => ({
	footer: { fontSize: fontSize.xs, color: colors.mutedForeground },
	unverified: { fontSize: fontSize.xs, color: colors.dangerText },
}))
