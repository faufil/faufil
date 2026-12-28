import { useTranslation } from 'react-i18next'

import { useNow } from '../hooks/useNow'
import type { AnnounceFailure } from '../hooks/useSoloOuting'
import { formatClockTime } from '../lib/format-clock-time'
import { fontSize, spacing, themedStyles } from '../theme'
import { Text } from './Text'

interface Props {
	durationMinutes: number
	plannedEndAt: Date | null
	failed: AnnounceFailure | null
}

// « Partir sans réseau » : what to know before confirming. An absence that runs past
// the planned end is said, since the end question will wait for the network.
export function SoloAbsenceNotes({ durationMinutes, plannedEndAt, failed }: Props) {
	const styles = useStyles()
	const { t, i18n } = useTranslation()
	const now = useNow()
	const pastEnd = plannedEndAt !== null && now + durationMinutes * 60_000 > plannedEndAt.getTime()
	return (
		<>
			{pastEnd && (
				<Text style={styles.warning} testID="solo-absence-past-end">
					{t('field.soloOuting.absencePastEnd', {
						time: formatClockTime(plannedEndAt, i18n.language),
					})}
				</Text>
			)}
			{failed && (
				<Text style={styles.error}>
					{t(
						failed === 'check-in-pending'
							? 'field.soloOuting.announceCheckInPending'
							: 'field.soloOuting.announceFailed',
					)}
				</Text>
			)}
		</>
	)
}

const useStyles = themedStyles((colors) => ({
	warning: { fontSize: fontSize.sm, color: colors.warningText, marginTop: spacing[3] },
	error: { fontSize: fontSize.sm, color: colors.destructive, marginTop: spacing[3] },
}))
