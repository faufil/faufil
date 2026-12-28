// « Mesures de diagnostic » at the top of « Plus » > « Diagnostic », shown only
// when the server asks this phone to measure. No switch (André, 2026-12-27): the card only says
// what is measured, when it last left and what the phone reads now.
// Maquette: docs/design-refs/2601-rejeu-suivi/renders/04-app-terrain-diagnostic.png.
import { useQuery } from '@tanstack/react-query'
import { Fragment, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { useIntervalWhenActive } from '../hooks/useIntervalWhenActive'
import { useRelativeTimeLabel } from '../hooks/useRelativeTimeLabel'
import type { LocationReading } from '../lib/location/types'
import { refreshMeasureFlag } from '../lib/phone-measures/config'
import { nativePhoneMeasures } from '../lib/phone-measures/native'
import {
	type PhoneMeasureNow,
	type PhoneMeasuresStatus,
	readPhoneMeasuresStatus,
} from '../lib/phone-measures/status'
import { useTRPCClient } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles } from '../theme'
import { Text } from './Text'

const STATUS_REFRESH_MS = 10_000
const MOBILE_NETWORKS = new Set(['2g', '3g', '4g', '5g', 'cellular'])

interface Props {
	lastReading?: LocationReading | null
	lastReportedAt?: Date | null
}

type Translate = ReturnType<typeof useTranslation>['t']

function networkLabel(t: Translate, now: PhoneMeasureNow | null): string {
	if (!now?.network) return t('field.profile.phoneMeasures.unknown')
	const network = t(`field.profile.phoneMeasures.networks.${now.network}`)
	// iPhone gives no signal level: the network alone.
	if (now.signal === null || !MOBILE_NETWORKS.has(now.network)) return network
	return t('field.profile.phoneMeasures.networkWithSignal', { network, signal: now.signal })
}

function onOff(t: Translate, value: boolean | null | undefined, on: string, off: string) {
	if (value === null || value === undefined) return t('field.profile.phoneMeasures.unknown')
	return t(`field.profile.phoneMeasures.${value ? on : off}`)
}

function Row({ label, value, testID }: { label: string; value: string; testID?: string }) {
	const styles = useStyles()
	return (
		// One stop for a screen reader: the label, then its value.
		<View style={styles.row} accessible>
			<Text style={styles.rowLabel}>{label}</Text>
			<Text style={styles.rowValue} testID={testID}>
				{value}
			</Text>
		</View>
	)
}

function usePhoneMeasuresStatus(): { measured: boolean; status: PhoneMeasuresStatus | null } {
	const trpcClient = useTRPCClient()
	// Asks the server; offline, the last answer kept on the phone (config.ts).
	const { data: measured = false } = useQuery({
		queryKey: ['phone-measures', 'config'],
		queryFn: () => refreshMeasureFlag(() => trpcClient.phoneMeasure.config.query()),
	})
	const [status, setStatus] = useState<PhoneMeasuresStatus | null>(null)
	const refresh = useCallback(() => {
		void readPhoneMeasuresStatus().then(setStatus)
	}, [])
	useIntervalWhenActive(refresh, measured ? STATUS_REFRESH_MS : false)
	return { measured, status }
}

// A build without the native module (or Jest) measures nothing: no card, no request.
export function PhoneMeasuresCard(props: Props) {
	return nativePhoneMeasures.isAvailable() ? <MeasuredPhoneCard {...props} /> : null
}

function MeasuredPhoneCard({ lastReading, lastReportedAt }: Props) {
	const styles = useStyles()
	const { t } = useTranslation()
	const { measured, status } = usePhoneMeasuresStatus()
	const lastSent = useRelativeTimeLabel(status?.lastSentAt ?? null)
	const lastPosition = useRelativeTimeLabel(lastReportedAt ?? null)
	if (!measured) return null

	const now = status?.now ?? null
	const unknown = t('field.profile.phoneMeasures.unknown')
	const rows = [
		{ key: 'network', value: networkLabel(t, now) },
		{
			key: 'battery',
			value:
				now?.batteryLevel != null
					? t('field.profile.phoneMeasures.batteryValue', { level: now.batteryLevel })
					: unknown,
		},
		{
			key: 'accuracy',
			value:
				lastReading?.accuracy != null
					? t('field.profile.transmissionAccuracyValue', {
							meters: Math.round(lastReading.accuracy),
						})
					: unknown,
		},
		{ key: 'lastPosition', value: lastPosition ?? t('field.profile.phoneMeasures.never') },
		{ key: 'powerSaver', value: onOff(t, now?.powerSaver, 'on', 'off') },
		{ key: 'soloOuting', value: onOff(t, now?.soloOutingActive, 'soloActive', 'soloNone') },
	]

	return (
		<View style={styles.wrapper} testID="phone-measures-card">
			<View style={styles.card}>
				<View style={styles.intro}>
					<Text style={styles.title} accessibilityRole="header">
						{t('field.profile.phoneMeasures.title')}
					</Text>
					<Text style={styles.hint}>{t('field.profile.phoneMeasures.hint')}</Text>
				</View>
				<Row
					label={t('field.profile.phoneMeasures.lastSent')}
					value={lastSent ?? t('field.profile.phoneMeasures.never')}
					testID="phone-measures-last-sent"
				/>
				<View style={styles.divider} />
				<Row
					label={t('field.profile.phoneMeasures.pending')}
					value={t('field.profile.phoneMeasures.pendingCount', { count: status?.pending ?? 0 })}
					testID="phone-measures-pending"
				/>
			</View>
			<View style={styles.section}>
				<Text style={styles.sectionTitle} accessibilityRole="header">
					{t('field.profile.phoneMeasures.nowTitle')}
				</Text>
				<View style={styles.card}>
					{rows.map((row, index) => (
						<Fragment key={row.key}>
							{index > 0 ? <View style={styles.divider} /> : null}
							<Row
								label={t(`field.profile.phoneMeasures.${row.key}`)}
								value={row.value}
								testID={`phone-measures-${row.key}`}
							/>
						</Fragment>
					))}
				</View>
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	wrapper: { gap: spacing[4], width: '100%' },
	section: { gap: spacing[2] },
	card: {
		backgroundColor: colors.card,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: 'hidden',
	},
	intro: {
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
		gap: spacing[1],
		borderBottomWidth: 1,
		borderBottomColor: colors.border,
	},
	title: { fontSize: fontSize.base, fontFamily: fontFamily.semibold, color: colors.foreground },
	hint: { fontSize: fontSize.sm, color: colors.mutedForeground },
	sectionTitle: {
		fontSize: fontSize.base,
		fontFamily: fontFamily.heading.semibold,
		color: colors.foreground,
		marginHorizontal: spacing[1],
	},
	row: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		justifyContent: 'space-between',
		alignItems: 'center',
		columnGap: spacing[3],
		rowGap: spacing[1],
		paddingVertical: spacing[3],
		paddingHorizontal: spacing[4],
	},
	rowLabel: { flexShrink: 1, fontSize: fontSize.base, color: colors.mutedForeground },
	rowValue: {
		flexGrow: 1,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
		color: colors.foreground,
		textAlign: 'right',
	},
	divider: { height: 1, backgroundColor: colors.border },
}))
