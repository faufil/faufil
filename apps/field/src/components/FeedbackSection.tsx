import { type FeedbackKind, feedbackKindSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch, TextInput, TouchableOpacity, View } from 'react-native'

import { useLiaisonState } from '../hooks/useLiaison'
import { getAppVersionValue } from '../lib/app-version'
import { getDeviceInfo } from '../lib/device-info'
import { exportDiagnosticLog } from '../lib/diagnostic-log'
import { runLiaisonGatedAction } from '../lib/mutation-liaison-feedback'
import { useTRPC } from '../lib/trpc'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { Text } from './Text'

// Same 2h window the diagnostic-log export uses (ProfileScreen) — one convention
// for "how far back" across the app.
const DIAGNOSTIC_LOG_WINDOW_HOURS = 2

const KINDS = feedbackKindSchema.options

// `feedback.submit` used to fire with no offline guard: react-query's default
// `networkMode: 'online'` pauses a mutation fired with no transport instead of failing
// it, so the send button spun forever while the Liaison was down. Same two-key shape as
// ChangeAssetSheet/PendingInvitationsSection's own use of `runLiaisonGatedAction`.
const FEEDBACK_SUBMIT_KEYS = {
	offline: 'field.feedback.offlineCannotSend',
	failed: 'field.feedback.error',
}

interface Props {
	operationId: string
	organizationId?: string | null
	// The last non-Profile tab the tester was on (MainTabs), so Tier-1's reported
	// screen reads "was on the Map", not "Profile".
	reportedRoute: string
}

// The App Terrain feedback entry, in the "Plus"/Profile tab beside
// the diagnostic-log export. A `kind` picker → free text → "attach diagnostic log"
// toggle (ON by default for `bug`, reusing exportDiagnosticLog), then a best-effort
// submit. Tier-1 context is auto-captured (app version, platform, route, locale, the
// current Operation/Organization).
export function FeedbackSection({ operationId, organizationId, reportedRoute }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()

	const [kind, setKind] = useState<FeedbackKind>('bug')
	const [body, setBody] = useState('')
	// Default follows the kind: on for a bug, off for idea/other. Changing the kind
	// resets it to that default; the tester can still override before sending.
	const [attachLog, setAttachLog] = useState(true)
	const [submitted, setSubmitted] = useState(false)
	// ProfileScreen only ever mounts this section inside an Operation, same
	// call as ChangeAssetSheet's own `useLiaisonState(true)`.
	const liaison = useLiaisonState(true)
	const offline = liaison.status === 'lost'
	const [feedbackKey, setFeedbackKey] = useState<string | null>(null)

	const submit = useMutation(
		trpc.feedback.submit.mutationOptions({
			onSuccess: () => {
				setBody('')
				setSubmitted(true)
			},
		}),
	)

	function handleKindChange(next: FeedbackKind) {
		setKind(next)
		setAttachLog(next === 'bug')
	}

	async function handleSubmit() {
		const trimmed = body.trim()
		if (!trimmed) return
		setSubmitted(false)
		const diagnosticLog = attachLog
			? await exportDiagnosticLog(DIAGNOSTIC_LOG_WINDOW_HOURS).catch(() => null)
			: null
		// Structured device context: the OS (android/ios), a clean OS version, the
		// hardware model and a stable device id, captured silently and degrading to null if
		// the native module is unavailable — never blocking or crashing the submit.
		const device = await getDeviceInfo().catch(() => null)
		runLiaisonGatedAction(offline, FEEDBACK_SUBMIT_KEYS, setFeedbackKey, (onError) =>
			submit.mutate(
				{
					kind,
					body: trimmed,
					app: 'field',
					platform: device?.platform ?? 'android',
					appVersion: getAppVersionValue(),
					osVersion: device?.osVersion ?? null,
					deviceModel: device?.deviceModel ?? null,
					deviceId: device?.deviceId ?? null,
					route: reportedRoute,
					locale: i18n.language,
					operationId,
					organizationId: organizationId ?? null,
					diagnosticLog,
				},
				{ onError },
			),
		)
	}

	return (
		<View style={styles.section}>
			<Text style={styles.sectionTitle}>{t('field.feedback.sectionTitle')}</Text>
			<View style={styles.card}>
				<Text style={styles.hint}>{t('field.feedback.hint')}</Text>

				<View style={styles.kindRow}>
					{KINDS.map((option) => {
						const active = option === kind
						return (
							<TouchableOpacity
								key={option}
								style={[styles.kindChip, active && styles.kindChipActive]}
								onPress={() => handleKindChange(option)}
							>
								<Text style={[styles.kindChipText, active && styles.kindChipTextActive]}>
									{t(`field.feedback.kinds.${option}`)}
								</Text>
							</TouchableOpacity>
						)
					})}
				</View>

				<TextInput
					style={styles.input}
					value={body}
					onChangeText={(text) => {
						setBody(text)
						setSubmitted(false)
					}}
					multiline
					numberOfLines={4}
					maxLength={10_000}
					placeholder={t('field.feedback.bodyPlaceholder')}
					placeholderTextColor={colors.mutedForeground}
					textAlignVertical="top"
				/>

				<View style={styles.row}>
					<Text style={styles.rowLabel}>{t('field.feedback.attachDiagnosticLog')}</Text>
					<Switch value={attachLog} onValueChange={setAttachLog} />
				</View>

				<TouchableOpacity
					style={[
						styles.primaryButton,
						(submit.isPending || !body.trim()) && styles.buttonDisabled,
					]}
					disabled={submit.isPending || !body.trim()}
					onPress={() => void handleSubmit()}
				>
					<Text style={styles.primaryButtonText}>
						{submit.isPending ? t('field.feedback.sending') : t('field.feedback.send')}
					</Text>
				</TouchableOpacity>

				{submitted ? <Text style={styles.successText}>{t('field.feedback.sent')}</Text> : null}
				{feedbackKey ? <Text style={styles.errorText}>{t(feedbackKey)}</Text> : null}
			</View>
		</View>
	)
}

const useStyles = themedStyles((colors) => ({
	section: { gap: spacing[2] },
	sectionTitle: {
		fontSize: fontSize.xs,
		fontFamily: fontFamily.heading.semibold,
		color: colors.mutedForeground,
		textTransform: 'uppercase',
		letterSpacing: 0.5,
		marginLeft: spacing[1],
	},
	card: {
		backgroundColor: colors.card,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: colors.border,
		padding: spacing[4],
		gap: spacing[3],
	},
	hint: { fontSize: fontSize.xs, color: colors.mutedForeground },
	kindRow: { flexDirection: 'row', gap: spacing[2] },
	kindChip: {
		flex: 1,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: radius.md,
		paddingVertical: spacing[2],
		alignItems: 'center',
	},
	kindChipActive: {
		borderColor: colors.primary,
		backgroundColor: colors.primarySurface,
	},
	kindChipText: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.mutedForeground,
	},
	kindChipTextActive: { color: colors.primaryStrong },
	input: {
		minHeight: 96,
		borderWidth: 1,
		// Meaningful boundary (input field); see LoginScreen's `input` style.
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		fontFamily: fontFamily.normal,
		color: colors.foreground,
	},
	row: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		gap: spacing[3],
	},
	rowLabel: { fontSize: fontSize.sm, color: colors.mutedForeground, flexShrink: 1 },
	primaryButton: {
		backgroundColor: colors.primaryDeep,
		borderRadius: radius.md,
		paddingVertical: spacing[3],
		alignItems: 'center',
	},
	buttonDisabled: { opacity: 0.5 },
	primaryButtonText: {
		color: colors.onPrimaryDeep,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	successText: { fontSize: fontSize.xs, color: colors.primaryStrong },
	errorText: { fontSize: fontSize.xs, color: colors.dangerText },
}))
