import { CloudOff, RefreshCw } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'

import type { QueryLoadState } from '../lib/query-load-state'
import { fontFamily, fontSize, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

interface Props {
	// Never 'ready' — a caller with data renders its own content instead. Typed as the
	// full union anyway so a screen can pass the resolved value straight through
	// without narrowing it twice.
	state: QueryLoadState
	onRetry: () => void
}

// The end of the indefinite spinner.
//
// The trap the ADR calls central: wiring `onlineManager` does not remove the endless
// turning circle, it *disguises* it. A query with no Liaison sits at
// `fetchStatus: 'paused'` and stays `isPending: true` — so a screen reading only that
// boolean draws the same spinner as before, now on a request that was never sent. For
// an operations tool that is the worst silence: the crew member believes data is one
// second away when in fact nothing is in flight and nothing will be.
//
// One shared placeholder rather than three hand-rolled ones, so the three situations
// stay phrased identically wherever they appear (map, "Moi", crew list).
export function QueryLoadPlaceholder({ state, onRetry }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()

	if (state === 'loading' || state === 'ready') {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={colors.primary} />
			</View>
		)
	}

	const paused = state === 'paused'
	return (
		<View style={styles.center}>
			{paused ? (
				<CloudOff size={28} color={colors.mutedForeground} />
			) : (
				<RefreshCw size={28} color={colors.mutedForeground} />
			)}
			<Text style={styles.title}>
				{paused ? t('field.loadState.paused') : t('field.loadState.error')}
			</Text>
			{paused && <Text style={styles.body}>{t('field.loadState.pausedBody')}</Text>}
			{/* Offered in both cases, deliberately. When paused, the request has not been
			    sent and waiting is the normal resolution — but the transport can be up while
			    the server is unreachable, which is exactly the state no automatic retry
			    covers, so the crew must never be left with only "wait". */}
			<TouchableOpacity style={styles.retry} onPress={onRetry} accessibilityRole="button">
				<Text style={styles.retryLabel}>{t('field.loadState.retry')}</Text>
			</TouchableOpacity>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	center: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center',
		gap: spacing[2],
		padding: spacing[6],
	},
	title: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
		textAlign: 'center',
	},
	body: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.normal,
		color: colors.mutedForeground,
		textAlign: 'center',
	},
	retry: {
		marginTop: spacing[2],
		paddingVertical: spacing[2],
		paddingHorizontal: spacing[4],
		borderRadius: 999,
		borderWidth: 1,
		borderColor: colors.border,
	},
	retryLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
	},
}))
