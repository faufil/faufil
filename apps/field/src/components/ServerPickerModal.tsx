import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TouchableOpacity, View } from 'react-native'
import { Text, TextInput } from './Text'

import { canUseServerSelection, useServerProfile } from '../lib/server-profile'
import { normalizeCustomAddress } from '../lib/server-profile-custom'
import { fontFamily, fontSize, radius, spacing, themedStyles, useTheme } from '../theme'
import { BottomSheet } from './BottomSheet'
import { ServerCustomFields, useCustomServerCheck } from './ServerCustomFields'
import { ServerOffgridFields } from './ServerOffgridFields'

interface Props {
	visible: boolean
	onClose: () => void
}

// Opened by tapping LoginScreen's environment badge (dev-only, see
// LoginScreen's own comment) or the undiscoverable version-tap gesture
// in the "Plus" tab (ProfileScreen) — lets a field crew switch server before
// signing in: Local/Production are fixed presets, the off-grid box (auth.serverOffgridLabel)
// is a self-hosted box brought on site whose address changes with every deployment,
// so it gets a text field instead.
export function ServerPickerModal({ visible, onClose }: Props) {
	const styles = useStyles()
	const { colors } = useTheme()
	const { t } = useTranslation()
	const { profile, availableProfiles, offgridAddress, localAddress, customAddress, setProfile } =
		useServerProfile()
	const [selectedId, setSelectedId] = useState(profile.id)
	const [offgridInput, setOffgridInput] = useState(offgridAddress)
	// The Local profile's API URL is overridable too now, so a dev whose local
	// API is served over HTTPS (an opt-in) can point the app at it. Left blank
	// it falls back to the built-in default, which is what it always was.
	const [localInput, setLocalInput] = useState(localAddress)
	const [customInput, setCustomInput] = useState(customAddress)
	const custom = useCustomServerCheck()
	// Guards the scrim/hardware-back close path (see requestClose below):
	// true while a "close without saving?" prompt has replaced the sheet's normal
	// content, in response to a close attempt that would have silently dropped a
	// typed-but-unvalidated address.
	const [confirmingDiscard, setConfirmingDiscard] = useState(false)

	// The modal isn't unmounted between opens (only its content is, via
	// `visible`), so these fields kept whatever the previous open left them: a
	// selection abandoned without validating would reappear on the next open, laid
	// over a different actually-active profile, with the button inert. Re-seed from
	// the real active profile every time the sheet opens so it always starts on the
	// truth — closing without validating then leaves no trace.
	useEffect(() => {
		if (!visible) return
		setSelectedId(profile.id)
		setOffgridInput(offgridAddress)
		setLocalInput(localAddress)
		setCustomInput(customAddress)
		custom.clearFailure()
		setConfirmingDiscard(false)
	}, [visible, profile.id, offgridAddress, localAddress, customAddress, custom.clearFailure])

	// One source of truth for the button's look and its actionability.
	const canUse =
		canUseServerSelection(selectedId, offgridInput) &&
		(selectedId !== 'custom' || (customInput.trim().length > 0 && !custom.checking))

	// Whether closing right now would drop a typed address nobody validated
	// yet: only true once there's actual, differing content in the field the current
	// selection shows (a bare radio tap with nothing typed has nothing worth losing).
	const drafts = {
		offgrid: [offgridInput, offgridAddress],
		local: [localInput, localAddress],
		custom: [customInput, customAddress],
	}
	const [draft, saved] = selectedId === 'production' ? ['', ''] : drafts[selectedId]
	const hasUnsavedAddress = draft.trim().length > 0 && draft.trim() !== saved.trim()

	// The single funnel every close attempt goes through (scrim tap and the
	// Android hardware back button both call BottomSheet's one `onClose` prop): a
	// typed, unvalidated address used to vanish silently through either path, with no
	// chance to reconsider. `handleUse` below applies the selection instead of
	// discarding it, so it calls the real `onClose` directly rather than this gate.
	function requestClose() {
		if (hasUnsavedAddress) {
			setConfirmingDiscard(true)
			return
		}
		onClose()
	}

	async function handleUseCustom() {
		const config = await custom.check(customInput)
		if (!config) return
		setProfile('custom', normalizeCustomAddress(customInput) ?? customInput.trim(), config)
		onClose()
	}

	function handleUse() {
		if (!canUse) return
		if (selectedId === 'custom') {
			void handleUseCustom()
			return
		}
		if (selectedId === 'offgrid') setProfile(selectedId, offgridInput)
		else if (selectedId === 'local') setProfile(selectedId, localInput)
		else setProfile(selectedId)
		onClose()
	}

	return (
		<BottomSheet visible={visible} onClose={requestClose}>
			{confirmingDiscard ? (
				<>
					<Text style={styles.title}>{t('auth.serverPickerDiscardTitle')}</Text>
					<Text style={styles.reason}>{t('auth.serverPickerDiscardBody')}</Text>
					<View style={styles.discardActions}>
						<TouchableOpacity
							style={styles.buttonSecondary}
							onPress={() => setConfirmingDiscard(false)}
						>
							<Text style={styles.buttonSecondaryText}>{t('auth.serverPickerDiscardCancel')}</Text>
						</TouchableOpacity>
						<TouchableOpacity
							style={[styles.button, styles.discardConfirmButton]}
							onPress={onClose}
						>
							<Text style={styles.buttonText}>{t('auth.serverPickerDiscardConfirm')}</Text>
						</TouchableOpacity>
					</View>
				</>
			) : (
				<>
					<Text style={styles.title}>{t('auth.serverPickerTitle')}</Text>
					{availableProfiles.map((available) => (
						<TouchableOpacity
							key={available.id}
							style={[styles.row, selectedId === available.id && styles.rowSelected]}
							onPress={() => setSelectedId(available.id)}
						>
							<View style={[styles.radio, selectedId === available.id && styles.radioSelected]} />
							<Text style={styles.rowLabel}>{available.label}</Text>
						</TouchableOpacity>
					))}
					<TouchableOpacity
						style={[styles.row, selectedId === 'offgrid' && styles.rowSelected]}
						onPress={() => setSelectedId('offgrid')}
					>
						<View style={[styles.radio, selectedId === 'offgrid' && styles.radioSelected]} />
						<Text style={styles.rowLabel}>{t('auth.serverOffgridLabel')}</Text>
					</TouchableOpacity>
					<TouchableOpacity
						style={[styles.row, selectedId === 'custom' && styles.rowSelected]}
						onPress={() => setSelectedId('custom')}
					>
						<View style={[styles.radio, selectedId === 'custom' && styles.radioSelected]} />
						<Text style={styles.rowLabel}>{t('auth.serverCustomLabel')}</Text>
					</TouchableOpacity>
					{selectedId === 'custom' && (
						<ServerCustomFields
							value={customInput}
							onChange={(value) => {
								setCustomInput(value)
								custom.clearFailure()
							}}
							checking={custom.checking}
							failure={custom.failure}
						/>
					)}
					{selectedId === 'local' && (
						<>
							{/* A persistent label. Unlike the placeholder (which
							   disappears at the first keystroke) or the accessibility label
							   (never rendered visually), this is the address's only
							   permanent visual cue once typing starts. */}
							<Text style={styles.inputLabel}>{t('auth.serverLocalAddress')}</Text>
							<TextInput
								style={styles.input}
								placeholder={t('auth.serverLocalPlaceholder')}
								placeholderTextColor={colors.mutedForeground}
								accessibilityLabel={t('auth.serverLocalAddress')}
								autoCapitalize="none"
								autoCorrect={false}
								keyboardType="numbers-and-punctuation"
								value={localInput}
								onChangeText={setLocalInput}
							/>
						</>
					)}
					{selectedId === 'offgrid' && (
						<ServerOffgridFields value={offgridInput} onChange={setOffgridInput} />
					)}
					<TouchableOpacity
						style={[styles.button, !canUse && styles.buttonDisabled]}
						onPress={handleUse}
						disabled={!canUse}
					>
						<Text style={styles.buttonText}>{t('auth.serverUse')}</Text>
					</TouchableOpacity>
				</>
			)}
		</BottomSheet>
	)
}

const useStyles = themedStyles((colors) => ({
	title: {
		fontSize: fontSize.lg,
		fontFamily: fontFamily.heading.bold,
		color: colors.foreground,
		marginBottom: spacing[1],
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: spacing[3],
		padding: spacing[3],
		borderRadius: radius.md,
		borderWidth: 1,
		borderColor: colors.border,
	},
	rowSelected: { borderColor: colors.primary, backgroundColor: colors.selectedSurface },
	radio: {
		width: 16,
		height: 16,
		borderRadius: 8,
		borderWidth: 2,
		borderColor: colors.border,
	},
	radioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
	rowLabel: { fontSize: fontSize.base, color: colors.foreground },
	// The address field's persistent visible label, above the input itself
	// (placeholder text alone disappears at the first keystroke).
	inputLabel: {
		fontSize: fontSize.sm,
		fontFamily: fontFamily.medium,
		color: colors.mutedForeground,
	},
	input: {
		borderWidth: 1,
		// Meaningful boundary (input field); see LoginScreen's `input` style.
		borderColor: colors.inputBorder,
		borderRadius: radius.md,
		padding: spacing[3],
		fontSize: fontSize.base,
		color: colors.foreground,
		backgroundColor: colors.background,
	},
	button: {
		backgroundColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 2,
		alignItems: 'center',
		marginTop: spacing[2],
	},
	// Warm[300] measured at 2.00:1 under the white `primaryForeground` label
	// this button always shows (no in-flight state to swap it for a spinner — `Use`
	// applies instantly). warm[500] (5.54:1) is the least change that clears WCAG
	// AA's 4.5:1 floor; see LoginScreen's `buttonDisabled` comment / packages/
	// design-tokens's contrast.test.ts.
	buttonDisabled: { backgroundColor: colors.disabledFill },
	// The visible reason a disabled button won't act.
	reason: { fontSize: fontSize.sm, color: colors.dangerText, marginTop: spacing[1] },
	buttonText: {
		color: colors.primaryForeground,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
	// The discard-confirmation's two side-by-side actions.
	discardActions: { flexDirection: 'row', gap: spacing[2] },
	discardConfirmButton: { flex: 1, marginTop: 0 },
	buttonSecondary: {
		flex: 1,
		borderWidth: 1,
		borderColor: colors.primary,
		borderRadius: radius.md,
		padding: spacing[4] - 3,
		alignItems: 'center',
	},
	buttonSecondaryText: {
		color: colors.primary,
		fontSize: fontSize.base,
		fontFamily: fontFamily.semibold,
	},
}))
