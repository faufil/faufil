import { useTranslation } from 'react-i18next'

import { formatAgeSince } from '@faufil/i18n'
import { useAnnounceOnAppear } from '../hooks/useAnnounceOnAppear'
import { useRestoredCacheAge } from '../hooks/useRestoredCacheAge'
import { fontFamily, fontSize, spacing, themedStyles } from '../theme'
import { Text } from './Text'

interface Props {
	// "Moi" tab's own placement under the roster card is deliberately smaller
	// and quieter (11.5px warm-400) than the default centered/muted line MapScreen and
	// MessagesScreen still mount unchanged — a prop rather than a second component,
	// since the underlying fact/behavior (useRestoredCacheAge, the testID) don't differ.
	variant?: 'default' | 'subtle'
}

// "un cache persisté dit sa date, sans jamais porter de verdict".
// Mounted directly on each view that reads persisted reference data (AssetScreen,
// MapScreen, MessagesScreen) so it renders whenever *that view* is still showing
// restored, unrefreshed data — independent of the Liaison banner (see
// useRestoredCacheAge.ts's own header comment for why the two must stay decoupled).
// Renders nothing once every whitelisted query it draws from has been refetched, with
// no user gesture required.
//
// Deliberately a plain informational line, not a color/severity badge: the
// choice to leave reference data without a Fraîcheur threshold stays true word for word —
// this states a fact, it does not grade one.
export function RestoredCacheNotice({ variant = 'default' }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const restoredAt = useRestoredCacheAge()
	const notice = restoredAt
		? t('field.restoredCache.notice', { age: formatAgeSince(t, restoredAt) })
		: null
	// `polite`: a plain fact, same tier as every surface but UnavailableBanner
	// (see its own comment). Re-announces if the formatted age bucket itself changes
	// (e.g. "2 min" → "3 min") across a re-render, not on a timer — this notice carries
	// no ticking interval of its own (see useRestoredCacheAge.ts).
	useAnnounceOnAppear(notice)
	if (!notice) return null
	return (
		<Text
			style={[styles.notice, variant === 'subtle' && styles.noticeSubtle]}
			accessibilityLiveRegion="polite"
			testID="restored-cache-notice"
		>
			{notice}
		</Text>
	)
}

const useStyles = themedStyles((colors) => ({
	notice: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
		textAlign: 'center',
		paddingVertical: spacing[1],
		backgroundColor: colors.background,
	},
	// Warm[400] measured at 3.38:1 on `card`, below the 4.5:1 WCAG AA text
	// floor even though this line only ever states a fact, never a verdict; warm[500]
	// (`mutedForeground`, 5.54:1, see packages/design-tokens's contrast.test.ts) is
	// the least change that clears it.
	noticeSubtle: {
		fontSize: fontSize.xs,
		color: colors.mutedForeground,
		backgroundColor: 'transparent',
	},
}))
